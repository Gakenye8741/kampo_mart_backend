import db from "../../drizzle/db";
import {
  savedItems,
  listings,
  services,
  hostels,
  projects,
  events,
  brandDeals,
  users,
  savedItemTypeEnum,
  TSelectSavedItem,
} from "../../drizzle/schema";

import {
  getListingsByIdsService,
  type ListingCard,
} from "../listings/listings.service";

import {
  eq,
  and,
  asc,
  desc,
  count,
  gt,
  isNull,
  inArray,
  sql,
  type SQL,
} from "drizzle-orm";

/* =========================================================
   TYPES & INTERFACES
   ========================================================= */

/**
 * Saved item type, derived from the saved_item_type pgEnum
 * (listing, service, hostel, project, event, brand_deal).
 */
export type SavedItemType = TSelectSavedItem["itemType"];

/**
 * Saved item sorting direction (by date saved).
 */
export type SavedItemSortOrder = "asc" | "desc";

/**
 * The transaction handle passed to db.transaction(async (tx) => ...)
 */
type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Saved items listing filters.
 *
 * Used by:
 * - "Saved" / favorites screen
 * - Filter tabs (Listings, Hostels, Services, ...)
 */
export interface ListSavedItemsFilters {
  itemType?: SavedItemType;

  page?: number;
  limit?: number;

  /** "desc" = most recently saved first (default) */
  sortOrder?: SavedItemSortOrder;
}

/**
 * Pagination metadata.
 */
export interface SavedItemPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Lightweight card for saved items that are not listings
 * (services, hostels, projects, events, brand deals).
 */
export interface SavedItemSummary {
  id: string;
  title: string;
  status: string;
  imageUrl: string | null;
}

/**
 * One row on the saved items screen.
 *
 * - `savedItem`   the saved_items row (use `savedItem.id` to remove it)
 * - `isAvailable` false when the target was removed, expired or
 *                 hidden since it was saved. The UI can show
 *                 "No longer available" and offer a remove button.
 * - `listing`     full listing card when itemType is "listing"
 * - `summary`     lightweight card for every other type
 */
export interface SavedItemEntry {
  savedItem: TSelectSavedItem;
  itemType: SavedItemType;
  isAvailable: boolean;
  listing: ListingCard | null;
  summary: SavedItemSummary | null;
}

/**
 * Paginated saved items response.
 */
export interface PaginatedSavedItems {
  data: SavedItemEntry[];
  pagination: SavedItemPagination;
}

/**
 * Result of saving an item.
 */
export interface SaveItemResult {
  savedItem: TSelectSavedItem;
  /** true when the item was already in the user's saved list */
  alreadySaved: boolean;
  /** Current favorite counter (listings only, otherwise null) */
  favoriteCount: number | null;
}

/**
 * Result of removing a saved item.
 */
export interface UnsaveItemResult {
  /** false when the item was not saved to begin with */
  removed: boolean;
  /** Current favorite counter (listings only, otherwise null) */
  favoriteCount: number | null;
}

/**
 * Result of toggling a saved item (heart button).
 */
export interface ToggleSavedItemResult {
  /** The state AFTER the toggle */
  saved: boolean;
  savedItem: TSelectSavedItem | null;
  favoriteCount: number | null;
}

/**
 * Saved item counts for the profile / tabs.
 */
export interface SavedItemCounts {
  total: number;
  byType: Record<string, number>;
}

/**
 * What the service needs to know about a save target.
 */
interface ResolvedSaveTarget {
  /** The person who owns the target (cannot save your own) */
  ownerId: string | null;
  /** Whether the target can currently be saved / shown */
  isAvailable: boolean;
}

/* =========================================================
   CONSTANTS
   ========================================================= */

/** Maximum saved items per user. */
const MAX_SAVED_ITEMS_PER_USER = 500;

/** Maximum IDs accepted by bulk status checks. */
const MAX_BULK_IDS = 100;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Human-friendly names used in error messages. */
const ITEM_TYPE_LABELS: Record<SavedItemType, string> = {
  listing: "Listing",
  service: "Service",
  hostel: "Hostel",
  project: "Project",
  event: "Event",
  brand_deal: "Deal",
};

/* =========================================================
   INTERNAL HELPERS
   ========================================================= */

/**
 * Normalizes pagination values.
 */
const normalizePagination = (
  page?: number,
  limit?: number
) => {
  const safePage =
    Number.isFinite(page) && page
      ? Math.max(1, Math.floor(page))
      : 1;

  const safeLimit =
    Number.isFinite(limit) && limit
      ? Math.min(50, Math.max(1, Math.floor(limit)))
      : 20;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

/**
 * Validates a UUID.
 */
const isValidUuid = (value: string): boolean => {
  return UUID_REGEX.test(value);
};

/**
 * Validates the item type against the database enum.
 */
const assertValidItemType = (itemType: string): void => {
  if (!savedItemTypeEnum.enumValues.includes(itemType as SavedItemType)) {
    throw new Error(
      `Invalid item type. Allowed types: ${savedItemTypeEnum.enumValues.join(", ")}`
    );
  }
};

/**
 * Validates the item type and item ID together.
 */
const assertValidSaveInput = (
  itemType: string,
  itemId: string
): void => {
  assertValidItemType(itemType);

  if (!itemId || !isValidUuid(itemId)) {
    throw new Error("Invalid item ID");
  }
};

/**
 * Throws unless the user exists and is active.
 */
const assertActiveUser = async (userId: string): Promise<void> => {
  const user = await db.query.users.findFirst({
    where: and(eq(users.id, userId), isNull(users.deletedAt)),
    columns: {
      id: true,
      isActive: true,
    },
  });

  if (!user) {
    throw new Error("User not found");
  }

  if (!user.isActive) {
    throw new Error("Your account is not active");
  }
};

/**
 * Looks up the thing being saved.
 *
 * savedItems.itemId is polymorphic (no foreign key), so this is the
 * ONLY thing stopping a client from saving an ID that does not exist
 * or points at the wrong table.
 *
 * Returns null when the target does not exist.
 */
const resolveSaveTarget = async (
  itemType: SavedItemType,
  itemId: string
): Promise<ResolvedSaveTarget | null> => {
  switch (itemType) {
    case "listing": {
      const row = await db.query.listings.findFirst({
        where: and(eq(listings.id, itemId), isNull(listings.deletedAt)),
        columns: { sellerId: true, status: true },
      });

      if (!row) return null;

      return {
        ownerId: row.sellerId,
        isAvailable: row.status === "active" || row.status === "reserved",
      };
    }

    case "service": {
      const row = await db.query.services.findFirst({
        where: eq(services.id, itemId),
        columns: { status: true, isActive: true },
      });

      if (!row) return null;

      return {
        ownerId: null,
        isAvailable: row.status === "active" && row.isActive,
      };
    }

    case "hostel": {
      const row = await db.query.hostels.findFirst({
        where: and(eq(hostels.id, itemId), isNull(hostels.deletedAt)),
        columns: { ownerId: true, status: true },
      });

      if (!row) return null;

      return {
        ownerId: row.ownerId,
        isAvailable: row.status === "active",
      };
    }

    case "project": {
      const row = await db.query.projects.findFirst({
        where: and(eq(projects.id, itemId), isNull(projects.deletedAt)),
        columns: { studentId: true, status: true },
      });

      if (!row) return null;

      return {
        ownerId: row.studentId,
        isAvailable: row.status === "active" || row.status === "funded",
      };
    }

    case "event": {
      const row = await db.query.events.findFirst({
        where: eq(events.id, itemId),
        columns: { organizerId: true, status: true },
      });

      if (!row) return null;

      return {
        ownerId: row.organizerId,
        isAvailable: row.status === "active",
      };
    }

    case "brand_deal": {
      const row = await db.query.brandDeals.findFirst({
        where: eq(brandDeals.id, itemId),
        columns: { status: true, endsAt: true },
      });

      if (!row) return null;

      return {
        ownerId: null,
        isAvailable:
          row.status === "active" && row.endsAt.getTime() > Date.now(),
      };
    }

    default:
      return null;
  }
};

/**
 * Throws unless the target can be saved by this user.
 *
 * Rules:
 * - The target must exist.
 * - The target must currently be available.
 * - You cannot save your own listing / hostel / project / event.
 */
const assertSavableTarget = async (
  userId: string,
  itemType: SavedItemType,
  itemId: string
): Promise<void> => {
  const label = ITEM_TYPE_LABELS[itemType];
  const target = await resolveSaveTarget(itemType, itemId);

  if (!target) {
    throw new Error(`${label} not found`);
  }

  if (!target.isAvailable) {
    throw new Error(`This ${label.toLowerCase()} is no longer available`);
  }

  if (target.ownerId && target.ownerId === userId) {
    throw new Error(`You cannot save your own ${label.toLowerCase()}`);
  }
};

/**
 * Adds 1 to a listing's favorite counter inside a transaction.
 *
 * updatedAt is deliberately kept as-is: favoriting a listing should
 * not make it look "recently edited" or change updatedAt sorting.
 */
const incrementListingFavorites = async (
  tx: DbTransaction,
  listingId: string
): Promise<void> => {
  await tx
    .update(listings)
    .set({
      favoriteCount: sql`${listings.favoriteCount} + 1`,
      updatedAt: sql`${listings.updatedAt}`,
    })
    .where(eq(listings.id, listingId));
};

/**
 * Subtracts 1 from the favorite counter of many listings
 * inside a transaction (never below 0).
 */
const decrementListingFavorites = async (
  tx: DbTransaction,
  listingIds: string[]
): Promise<void> => {
  if (listingIds.length === 0) return;

  await tx
    .update(listings)
    .set({
      favoriteCount: sql`GREATEST(${listings.favoriteCount} - 1, 0)`,
      updatedAt: sql`${listings.updatedAt}`,
    })
    .where(inArray(listings.id, listingIds));
};

/**
 * Reads the current favorite counter (listings only).
 */
const getFavoriteCount = async (
  itemType: SavedItemType,
  itemId: string
): Promise<number | null> => {
  if (itemType !== "listing") return null;

  const listing = await db.query.listings.findFirst({
    where: eq(listings.id, itemId),
    columns: { favoriteCount: true },
  });

  return listing ? listing.favoriteCount : null;
};

/**
 * Loads lightweight cards for non-listing saved items.
 *
 * Only targets that are currently available are returned;
 * anything missing from the result is treated as unavailable.
 */
const loadTargetSummaries = async (
  itemType: Exclude<SavedItemType, "listing">,
  ids: string[]
): Promise<SavedItemSummary[]> => {
  if (ids.length === 0) return [];

  switch (itemType) {
    case "service": {
      const rows = await db
        .select({
          id: services.id,
          title: services.title,
          status: services.status,
        })
        .from(services)
        .where(
          and(
            inArray(services.id, ids),
            eq(services.status, "active"),
            eq(services.isActive, true)
          )
        );

      return rows.map((row) => ({ ...row, imageUrl: null }));
    }

    case "hostel": {
      const rows = await db
        .select({
          id: hostels.id,
          title: hostels.name,
          status: hostels.status,
        })
        .from(hostels)
        .where(
          and(
            inArray(hostels.id, ids),
            isNull(hostels.deletedAt),
            eq(hostels.status, "active")
          )
        );

      return rows.map((row) => ({ ...row, imageUrl: null }));
    }

    case "project": {
      const rows = await db
        .select({
          id: projects.id,
          title: projects.title,
          status: projects.status,
          imageUrl: projects.coverUrl,
        })
        .from(projects)
        .where(
          and(
            inArray(projects.id, ids),
            isNull(projects.deletedAt),
            inArray(projects.status, ["active", "funded"])
          )
        );

      return rows;
    }

    case "event": {
      const rows = await db
        .select({
          id: events.id,
          title: events.title,
          status: events.status,
          imageUrl: events.posterUrl,
        })
        .from(events)
        .where(
          and(inArray(events.id, ids), eq(events.status, "active"))
        );

      return rows;
    }

    case "brand_deal": {
      const rows = await db
        .select({
          id: brandDeals.id,
          title: brandDeals.title,
          status: brandDeals.status,
        })
        .from(brandDeals)
        .where(
          and(
            inArray(brandDeals.id, ids),
            eq(brandDeals.status, "active"),
            gt(brandDeals.endsAt, new Date())
          )
        );

      return rows.map((row) => ({ ...row, imageUrl: null }));
    }

    default:
      return [];
  }
};

/**
 * Attaches the real item (listing card or summary) to each
 * saved_items row, keeping the original order.
 *
 * Runs ONE query per item type present on the page,
 * never one query per row.
 */
const hydrateSavedItems = async (
  rows: TSelectSavedItem[]
): Promise<SavedItemEntry[]> => {
  if (rows.length === 0) return [];

  const idsByType = new Map<SavedItemType, string[]>();

  rows.forEach((row) => {
    const ids = idsByType.get(row.itemType) ?? [];
    ids.push(row.itemId);
    idsByType.set(row.itemType, ids);
  });

  // Listings: reuse the listing card (seller, category, cover image)
  const listingIds = idsByType.get("listing") ?? [];

  const listingCards =
    listingIds.length > 0
      ? await getListingsByIdsService(listingIds, true)
      : [];

  const listingMap = new Map(listingCards.map((card) => [card.id, card]));

  // Everything else: lightweight summaries
  const summaryMap = new Map<string, SavedItemSummary>();

  for (const [itemType, ids] of idsByType) {
    if (itemType === "listing") continue;

    const summaries = await loadTargetSummaries(itemType, ids);

    summaries.forEach((summary) => {
      summaryMap.set(`${itemType}:${summary.id}`, summary);
    });
  }

  return rows.map((row) => {
    if (row.itemType === "listing") {
      const listing = listingMap.get(row.itemId) ?? null;

      return {
        savedItem: row,
        itemType: row.itemType,
        isAvailable: listing !== null,
        listing,
        summary: null,
      };
    }

    const summary = summaryMap.get(`${row.itemType}:${row.itemId}`) ?? null;

    return {
      savedItem: row,
      itemType: row.itemType,
      isAvailable: summary !== null,
      listing: null,
      summary,
    };
  });
};

/* =========================================================
   SAVED ITEM — SAVE
   ========================================================= */

/**
 * Saves an item to the user's favorites.
 *
 * Features:
 * - Validates the item type and ID.
 * - Checks the user is active.
 * - Checks the target exists and is available.
 * - Blocks saving your own listing / hostel / project / event.
 * - Enforces a per-user limit (500).
 * - Idempotent: saving twice returns the existing row with
 *   alreadySaved = true and does NOT double-count.
 * - For listings, increments favoriteCount in the SAME transaction
 *   as the insert, so the counter can never drift.
 *
 * The unique index (userId, itemType, itemId) is the final
 * protection against two simultaneous saves.
 */
export const saveItemService = async (
  userId: string,
  itemType: SavedItemType,
  itemId: string
): Promise<SaveItemResult> => {
  assertValidSaveInput(itemType, itemId);

  await assertActiveUser(userId);
  await assertSavableTarget(userId, itemType, itemId);

  const result = await db.transaction(async (tx) => {
    const existing = await tx.query.savedItems.findFirst({
      where: and(
        eq(savedItems.userId, userId),
        eq(savedItems.itemType, itemType),
        eq(savedItems.itemId, itemId)
      ),
    });

    if (existing) {
      return { savedItem: existing, alreadySaved: true };
    }

    const [totals] = await tx
      .select({ total: count() })
      .from(savedItems)
      .where(eq(savedItems.userId, userId));

    if (Number(totals?.total ?? 0) >= MAX_SAVED_ITEMS_PER_USER) {
      throw new Error(
        `You can save up to ${MAX_SAVED_ITEMS_PER_USER} items. Remove some before saving more`
      );
    }

    const [inserted] = await tx
      .insert(savedItems)
      .values({ userId, itemType, itemId })
      .onConflictDoNothing()
      .returning();

    // A parallel request inserted the same row first
    if (!inserted) {
      const concurrent = await tx.query.savedItems.findFirst({
        where: and(
          eq(savedItems.userId, userId),
          eq(savedItems.itemType, itemType),
          eq(savedItems.itemId, itemId)
        ),
      });

      if (!concurrent) {
        throw new Error("Failed to save item");
      }

      return { savedItem: concurrent, alreadySaved: true };
    }

    if (itemType === "listing") {
      await incrementListingFavorites(tx, itemId);
    }

    return { savedItem: inserted, alreadySaved: false };
  });

  return {
    ...result,
    favoriteCount: await getFavoriteCount(itemType, itemId),
  };
};

/**
 * Saves a listing.
 *
 * Shortcut for the most common case (marketplace heart button).
 */
export const saveListingService = async (
  userId: string,
  listingId: string
): Promise<SaveItemResult> => {
  return saveItemService(userId, "listing", listingId);
};

/* =========================================================
   SAVED ITEM — UNSAVE
   ========================================================= */

/**
 * Removes an item from the user's favorites.
 *
 * Features:
 * - Idempotent: removing something that is not saved returns
 *   { removed: false } instead of throwing.
 * - Works even if the target was deleted or hidden since it
 *   was saved (so users can always clean up their list).
 * - For listings, decrements favoriteCount (never below 0) in
 *   the SAME transaction as the delete.
 */
export const unsaveItemService = async (
  userId: string,
  itemType: SavedItemType,
  itemId: string
): Promise<UnsaveItemResult> => {
  assertValidSaveInput(itemType, itemId);

  const removed = await db.transaction(async (tx) => {
    const deleted = await tx
      .delete(savedItems)
      .where(
        and(
          eq(savedItems.userId, userId),
          eq(savedItems.itemType, itemType),
          eq(savedItems.itemId, itemId)
        )
      )
      .returning({ id: savedItems.id });

    if (deleted.length === 0) {
      return false;
    }

    if (itemType === "listing") {
      await decrementListingFavorites(tx, [itemId]);
    }

    return true;
  });

  return {
    removed,
    favoriteCount: await getFavoriteCount(itemType, itemId),
  };
};

/**
 * Unsaves a listing.
 */
export const unsaveListingService = async (
  userId: string,
  listingId: string
): Promise<UnsaveItemResult> => {
  return unsaveItemService(userId, "listing", listingId);
};

/**
 * Removes a saved item using the saved_items row ID.
 *
 * Useful on the favorites screen, where each row already has its
 * own ID (including rows whose target is no longer available).
 *
 * Users can only remove their own saved items.
 */
export const removeSavedItemByIdService = async (
  savedItemId: string,
  userId: string
): Promise<UnsaveItemResult> => {
  if (!savedItemId || !isValidUuid(savedItemId)) {
    throw new Error("Invalid saved item ID");
  }

  const savedItem = await db.query.savedItems.findFirst({
    where: and(
      eq(savedItems.id, savedItemId),
      eq(savedItems.userId, userId)
    ),
  });

  if (!savedItem) {
    throw new Error("Saved item not found");
  }

  return unsaveItemService(userId, savedItem.itemType, savedItem.itemId);
};

/**
 * Removes every saved item of a user, optionally only one type.
 *
 * Favorite counters of the affected listings are decremented in the
 * same transaction. Returns the number of rows removed.
 */
export const clearSavedItemsService = async (
  userId: string,
  itemType?: SavedItemType
): Promise<number> => {
  if (itemType) {
    assertValidItemType(itemType);
  }

  const conditions: SQL[] = [eq(savedItems.userId, userId)];

  if (itemType) {
    conditions.push(eq(savedItems.itemType, itemType));
  }

  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(savedItems)
      .where(and(...conditions))
      .returning({
        itemType: savedItems.itemType,
        itemId: savedItems.itemId,
      });

    const listingIds = deleted
      .filter((row) => row.itemType === "listing")
      .map((row) => row.itemId);

    await decrementListingFavorites(tx, listingIds);

    return deleted.length;
  });
};

/* =========================================================
   SAVED ITEM — TOGGLE
   ========================================================= */

/**
 * Toggles a saved item (the heart button).
 *
 * - Saved     -> removes it
 * - Not saved -> saves it (with all the save checks)
 *
 * Returns the state AFTER the toggle so the UI can update
 * without another request.
 */
export const toggleSavedItemService = async (
  userId: string,
  itemType: SavedItemType,
  itemId: string
): Promise<ToggleSavedItemResult> => {
  assertValidSaveInput(itemType, itemId);

  const alreadySaved = await isItemSavedService(userId, itemType, itemId);

  if (alreadySaved) {
    const { favoriteCount } = await unsaveItemService(
      userId,
      itemType,
      itemId
    );

    return {
      saved: false,
      savedItem: null,
      favoriteCount,
    };
  }

  const { savedItem, favoriteCount } = await saveItemService(
    userId,
    itemType,
    itemId
  );

  return {
    saved: true,
    savedItem,
    favoriteCount,
  };
};

/**
 * Toggles a saved listing.
 */
export const toggleSavedListingService = async (
  userId: string,
  listingId: string
): Promise<ToggleSavedItemResult> => {
  return toggleSavedItemService(userId, "listing", listingId);
};

/* =========================================================
   SAVED ITEM — READ (SINGLE)
   ========================================================= */

/**
 * Checks whether the user has saved an item.
 */
export const isItemSavedService = async (
  userId: string,
  itemType: SavedItemType,
  itemId: string
): Promise<boolean> => {
  assertValidSaveInput(itemType, itemId);

  const row = await db.query.savedItems.findFirst({
    where: and(
      eq(savedItems.userId, userId),
      eq(savedItems.itemType, itemType),
      eq(savedItems.itemId, itemId)
    ),
    columns: {
      id: true,
    },
  });

  return Boolean(row);
};

/**
 * Retrieves the saved_items row for an item, if saved.
 */
export const getSavedItemService = async (
  userId: string,
  itemType: SavedItemType,
  itemId: string
): Promise<TSelectSavedItem | undefined> => {
  assertValidSaveInput(itemType, itemId);

  return db.query.savedItems.findFirst({
    where: and(
      eq(savedItems.userId, userId),
      eq(savedItems.itemType, itemType),
      eq(savedItems.itemId, itemId)
    ),
  });
};

/* =========================================================
   SAVED ITEM — READ (BULK STATUS)
   ========================================================= */

/**
 * Tells the UI which items in a feed the user has already saved.
 *
 * Call this ONCE per page of results (instead of one request per
 * card) and use the map to fill the hearts:
 *
 *   const saved = await getSavedStatusService(userId, "listing", ids);
 *   saved[listing.id] // true | false
 *
 * Invalid IDs are ignored. At most 100 IDs are checked.
 */
export const getSavedStatusService = async (
  userId: string,
  itemType: SavedItemType,
  itemIds: string[]
): Promise<Record<string, boolean>> => {
  assertValidItemType(itemType);

  const ids = [...new Set(itemIds)]
    .filter((id) => isValidUuid(id))
    .slice(0, MAX_BULK_IDS);

  const status: Record<string, boolean> = {};

  ids.forEach((id) => {
    status[id] = false;
  });

  if (ids.length === 0) {
    return status;
  }

  const rows = await db
    .select({ itemId: savedItems.itemId })
    .from(savedItems)
    .where(
      and(
        eq(savedItems.userId, userId),
        eq(savedItems.itemType, itemType),
        inArray(savedItems.itemId, ids)
      )
    );

  rows.forEach((row) => {
    status[row.itemId] = true;
  });

  return status;
};

/* =========================================================
   SAVED ITEM — LIST
   ========================================================= */

/**
 * Retrieves the user's saved items with:
 *
 * - Item type filtering (listings, hostels, services, ...)
 * - Pagination
 * - Most recently saved first (or oldest first)
 * - The real item attached (listing card or summary)
 * - An isAvailable flag for items that disappeared
 *
 * Pagination counts saved rows, so a page can contain
 * unavailable items; the UI should render them as
 * "No longer available" with a remove button.
 */
export const listSavedItemsService = async (
  userId: string,
  filters: ListSavedItemsFilters = {}
): Promise<PaginatedSavedItems> => {
  if (filters.itemType) {
    assertValidItemType(filters.itemType);
  }

  const {
    page,
    limit,
    offset,
  } = normalizePagination(
    filters.page,
    filters.limit
  );

  const conditions: SQL[] = [eq(savedItems.userId, userId)];

  if (filters.itemType) {
    conditions.push(eq(savedItems.itemType, filters.itemType));
  }

  const whereCondition = and(...conditions);

  const orderBy =
    filters.sortOrder === "asc"
      ? [asc(savedItems.createdAt), asc(savedItems.id)]
      : [desc(savedItems.createdAt), desc(savedItems.id)];

  const [rows, totalResult] = await Promise.all([
    db
      .select()
      .from(savedItems)
      .where(whereCondition)
      .orderBy(...orderBy)
      .limit(limit)
      .offset(offset),

    db
      .select({
        total: count(),
      })
      .from(savedItems)
      .where(whereCondition),
  ]);

  const data = await hydrateSavedItems(rows);

  const total = Number(totalResult[0]?.total ?? 0);

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

/**
 * Retrieves the user's saved LISTINGS only.
 *
 * Shortcut for the marketplace "Saved" tab.
 */
export const getMySavedListingsService = async (
  userId: string,
  filters: Omit<ListSavedItemsFilters, "itemType"> = {}
): Promise<PaginatedSavedItems> => {
  return listSavedItemsService(userId, {
    ...filters,
    itemType: "listing",
  });
};

/* =========================================================
   SAVED ITEM — COUNT
   ========================================================= */

/**
 * Counts the user's saved items, optionally of one type.
 */
export const countSavedItemsService = async (
  userId: string,
  itemType?: SavedItemType
): Promise<number> => {
  if (itemType) {
    assertValidItemType(itemType);
  }

  const conditions: SQL[] = [eq(savedItems.userId, userId)];

  if (itemType) {
    conditions.push(eq(savedItems.itemType, itemType));
  }

  const [result] = await db
    .select({
      total: count(),
    })
    .from(savedItems)
    .where(and(...conditions));

  return Number(result?.total ?? 0);
};

/**
 * Counts how many users saved a particular item.
 *
 * Useful for seller insights ("12 people saved your listing").
 * For listings this should match listings.favoriteCount.
 */
export const countItemSavesService = async (
  itemType: SavedItemType,
  itemId: string
): Promise<number> => {
  assertValidSaveInput(itemType, itemId);

  const [result] = await db
    .select({
      total: count(),
    })
    .from(savedItems)
    .where(
      and(
        eq(savedItems.itemType, itemType),
        eq(savedItems.itemId, itemId)
      )
    );

  return Number(result?.total ?? 0);
};

/**
 * Retrieves the user's saved item counts per type.
 *
 * Useful for:
 * - Tab badges on the favorites screen
 * - Profile statistics
 *
 * Every type is present in the result (zero when empty).
 */
export const getSavedItemCountsService = async (
  userId: string
): Promise<SavedItemCounts> => {
  const rows = await db
    .select({
      itemType: savedItems.itemType,
      total: count(),
    })
    .from(savedItems)
    .where(eq(savedItems.userId, userId))
    .groupBy(savedItems.itemType);

  const byType: Record<string, number> = {};

  savedItemTypeEnum.enumValues.forEach((itemType) => {
    byType[itemType] = 0;
  });

  let total = 0;

  rows.forEach((row) => {
    const value = Number(row.total ?? 0);
    byType[row.itemType] = value;
    total += value;
  });

  return {
    total,
    byType,
  };
};

/* =========================================================
   SAVED ITEM — ORPHAN CLEANUP
   ========================================================= */

/**
 * Removes every saved_items row pointing at one item.
 *
 * Call this when a target is permanently deleted
 * (for example from permanentlyDeleteListingService).
 * Soft-deleted items do NOT need this: they simply show up as
 * "No longer available" and users can remove them themselves.
 *
 * For listings the favorite counter is reset to 0.
 * Returns the number of rows removed.
 */
export const removeAllSavesForItemService = async (
  itemType: SavedItemType,
  itemId: string
): Promise<number> => {
  assertValidSaveInput(itemType, itemId);

  return db.transaction(async (tx) => {
    const deleted = await tx
      .delete(savedItems)
      .where(
        and(
          eq(savedItems.itemType, itemType),
          eq(savedItems.itemId, itemId)
        )
      )
      .returning({ id: savedItems.id });

    if (itemType === "listing" && deleted.length > 0) {
      await tx
        .update(listings)
        .set({
          favoriteCount: 0,
          updatedAt: sql`${listings.updatedAt}`,
        })
        .where(eq(listings.id, itemId));
    }

    return deleted.length;
  });
};

/**
 * Safety-net cleanup for saved items whose target row no longer
 * exists in the database at all (hard-deleted).
 *
 * savedItems.itemId has no foreign key, so nothing cleans these up
 * automatically. Run on a schedule (for example, weekly).
 *
 * Returns the number of rows removed.
 */
export const deleteOrphanedSavedItemsService = async (): Promise<number> => {
  const targets: { itemType: SavedItemType; exists: SQL }[] = [
    {
      itemType: "listing",
      exists: sql`EXISTS (SELECT 1 FROM ${listings} WHERE ${listings.id} = ${savedItems.itemId})`,
    },
    {
      itemType: "service",
      exists: sql`EXISTS (SELECT 1 FROM ${services} WHERE ${services.id} = ${savedItems.itemId})`,
    },
    {
      itemType: "hostel",
      exists: sql`EXISTS (SELECT 1 FROM ${hostels} WHERE ${hostels.id} = ${savedItems.itemId})`,
    },
    {
      itemType: "project",
      exists: sql`EXISTS (SELECT 1 FROM ${projects} WHERE ${projects.id} = ${savedItems.itemId})`,
    },
    {
      itemType: "event",
      exists: sql`EXISTS (SELECT 1 FROM ${events} WHERE ${events.id} = ${savedItems.itemId})`,
    },
    {
      itemType: "brand_deal",
      exists: sql`EXISTS (SELECT 1 FROM ${brandDeals} WHERE ${brandDeals.id} = ${savedItems.itemId})`,
    },
  ];

  let removed = 0;

  for (const target of targets) {
    const deleted = await db
      .delete(savedItems)
      .where(
        and(
          eq(savedItems.itemType, target.itemType),
          sql`NOT ${target.exists}`
        )
      )
      .returning({ id: savedItems.id });

    removed += deleted.length;
  }

  return removed;
};