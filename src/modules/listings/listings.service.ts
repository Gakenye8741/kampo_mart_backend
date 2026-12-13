import db from "../../drizzle/db";
import {
  listings,
  listingImages,
  users,
  campuses,
  categories,
  tradeDeals,
  moderationActions,
  verifications,
  listingStatusEnum,
  TInsertListing,
  TSelectListing,
  TSelectListingImage,
  TSelectUser,
  TSelectCategory,
  TSelectCampus,
} from "../../drizzle/schema";

import { getCategoryAndDescendantIdsService } from "../categories/categories.service";

import {
  eq,
  and,
  or,
  ilike,
  asc,
  desc,
  count,
  ne,
  gte,
  lte,
  lt,
  isNull,
  isNotNull,
  inArray,
  sql,
  type SQL,
  type SQLWrapper,
} from "drizzle-orm";

/* =========================================================
   TYPES & INTERFACES
   ========================================================= */

/**
 * Listing status, derived from the listing_status pgEnum
 * (draft, pending, active, reserved, sold, expired, removed).
 */
export type ListingStatus = TSelectListing["status"];

/**
 * Listing condition, derived from the listing_condition pgEnum
 * (new, like_new, good, fair, poor).
 */
export type ListingCondition = NonNullable<TSelectListing["condition"]>;

/**
 * Supported listing sorting fields.
 */
export type ListingSortBy =
  | "createdAt"
  | "updatedAt"
  | "priceKes"
  | "viewCount"
  | "favoriteCount"
  | "title";

/**
 * Listing sorting direction.
 */
export type ListingSortOrder = "asc" | "desc";

/**
 * The person performing an action.
 *
 * The service layer enforces ownership:
 * - Sellers can only manage their own listings.
 * - Admins can manage every listing.
 *
 * Controllers build this from the authenticated user:
 *   { id: req.user.id, role: req.user.role }
 */
export interface ListingActor {
  id: string;
  role: TSelectUser["role"];
}

/**
 * Public seller information that is safe to show on a listing.
 *
 * Never includes phone, email, password hash, etc.
 */
export type ListingSellerSummary = Pick<
  TSelectUser,
  | "id"
  | "fullName"
  | "avatarUrl"
  | "trustTier"
  | "ratingAvg"
  | "ratingCount"
  | "isPhoneVerified"
  | "createdAt"
> & {
  /** True when the seller has an approved verification */
  isVerified: boolean;
};

/**
 * Short category information shown on a listing.
 */
export type ListingCategorySummary = Pick<
  TSelectCategory,
  "id" | "name" | "slug" | "parentId"
>;

/**
 * Short campus information shown on a listing.
 */
export type ListingCampusSummary = Pick<
  TSelectCampus,
  "id" | "name" | "slug" | "county" | "town"
>;

/**
 * Listing card.
 *
 * Lightweight shape used in feeds, search results and
 * seller profiles. Contains only the cover image.
 */
export type ListingCard = TSelectListing & {
  seller: ListingSellerSummary;
  category: ListingCategorySummary | null;
  images: TSelectListingImage[];
};

/**
 * Full listing details.
 *
 * Includes the seller, campus, category and every image
 * (cover image first).
 */
export type ListingDetails = TSelectListing & {
  seller: ListingSellerSummary;
  campus: ListingCampusSummary;
  category: ListingCategorySummary | null;
  images: TSelectListingImage[];
};

/**
 * Listing listing filters.
 *
 * Used by:
 * - Marketplace feed
 * - Search and filtering interfaces
 * - Seller dashboards ("My listings")
 * - Admin moderation queue
 */
export interface ListListingsFilters {
  search?: string;
  campusId?: string;

  categoryId?: string;
  /** Include listings from child categories (default: true) */
  includeSubcategories?: boolean;

  sellerId?: string;
  status?: ListingStatus | ListingStatus[];
  condition?: ListingCondition | ListingCondition[];

  minPriceKes?: number;
  maxPriceKes?: number;
  isNegotiable?: boolean;
  /** true = only listings with a currently active boost */
  isBoosted?: boolean;

  location?: string;
  createdAfter?: Date;
  excludeId?: string;

  /** Only statuses that may be shown to the public (active, reserved, sold) */
  publicOnly?: boolean;
  /** Include soft-deleted listings (admin only) */
  includeDeleted?: boolean;
  /** Show currently boosted listings first (default: false) */
  boostedFirst?: boolean;

  page?: number;
  limit?: number;

  sortBy?: ListingSortBy;
  sortOrder?: ListingSortOrder;
}

/**
 * Pagination metadata.
 */
export interface ListingPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Paginated listing response.
 */
export interface PaginatedListings {
  data: ListingCard[];
  pagination: ListingPagination;
}

/**
 * Image supplied when creating or adding listing images.
 */
export interface ListingImageInput {
  url: string;
  sortOrder?: number;
  isCover?: boolean;
}

/**
 * Required and optional fields when creating a listing.
 *
 * Server-controlled fields cannot be supplied:
 * - id, createdAt, updatedAt, deletedAt, soldAt
 * - viewCount, favoriteCount
 * - isBoosted, boostExpiresAt
 * - status (only "draft" or "pending" can be requested)
 */
export type CreateListingPayload = Pick<
  TInsertListing,
  "sellerId" | "campusId" | "title" | "description" | "priceKes"
> &
  Partial<
    Pick<
      TInsertListing,
      | "categoryId"
      | "isNegotiable"
      | "condition"
      | "location"
      | "contactPhone"
      | "contactWhatsapp"
      | "metadata"
    >
  > & {
    status?: "draft" | "pending";
  };

/**
 * Options when creating a listing.
 *
 * FIXED: `actor` is now required here so the service can
 *        enforce campus ownership.
 */
export interface CreateListingOptions {
  /**
   * Publish immediately (skip moderation).
   * Intended for trusted sellers or admins.
   */
  autoApprove?: boolean;
  /**
   * The caller. Required so the service can enforce that
   * sellers can only post to their own campus.
   */
  actor: ListingActor;
}

/**
 * Allowed listing update fields.
 *
 * Prevents clients from changing:
 * - id, sellerId, campusId
 * - status (use the status services)
 * - viewCount, favoriteCount
 * - isBoosted, boostExpiresAt
 * - createdAt, soldAt, deletedAt
 */
export type UpdateListingPayload = Partial<
  Pick<
    TInsertListing,
    | "title"
    | "description"
    | "priceKes"
    | "isNegotiable"
    | "condition"
    | "categoryId"
    | "location"
    | "contactPhone"
    | "contactWhatsapp"
    | "metadata"
  >
>;

/**
 * Options when updating a listing.
 */
export interface UpdateListingOptions {
  /**
   * When a seller edits the title, description or category of an
   * ACTIVE listing, send it back to "pending" for re-approval.
   */
  requireReapproval?: boolean;
}

/**
 * Options when changing a listing status.
 */
export interface ChangeListingStatusOptions {
  /** Moderation note (stored with the removal record) */
  reason?: string;
  /** Publish immediately when moving to "pending" */
  autoApprove?: boolean;
}

/**
 * Bulk image reorder item.
 */
export interface ReorderListingImageItem {
  id: string;
  sortOrder: number;
}

/**
 * Listing dashboard statistics.
 */
export interface ListingStats {
  total: number;
  byStatus: Record<string, number>;
  boosted: number;
  averageActivePriceKes: number;
}

/**
 * Seller dashboard statistics.
 */
export interface SellerListingStats {
  total: number;
  byStatus: Record<string, number>;
  totalViews: number;
  totalFavorites: number;
}

/**
 * Price range for filter sliders.
 */
export interface ListingPriceRange {
  minPriceKes: number;
  maxPriceKes: number;
}

/**
 * Active listing count per category.
 */
export interface ListingCategoryCount {
  categoryId: string | null;
  total: number;
}

/* =========================================================
   CONSTANTS
   ========================================================= */

/** Maximum images per listing. */
const MAX_LISTING_IMAGES = 10;

/** Maximum price (KES). */
const MAX_PRICE_KES = 100_000_000;

/** Maximum open (draft / pending / active / reserved) listings per seller. */
const MAX_OPEN_LISTINGS_PER_SELLER = 100;

/** A seller cannot post the same title twice inside this window. */
const DUPLICATE_WINDOW_HOURS = 24;

/** Active listings expire after this many days. */
const LISTING_LIFETIME_DAYS = 60;

/** Statuses that count as "open" for seller limits and duplicate checks. */
const OPEN_LISTING_STATUSES: ListingStatus[] = [
  "draft",
  "pending",
  "active",
  "reserved",
];

/** Statuses that may be viewed by the public. */
const PUBLIC_LISTING_STATUSES: ListingStatus[] = [
  "active",
  "reserved",
  "sold",
];

/**
 * Status changes sellers may make themselves.
 *
 * Sellers can never publish directly (pending -> active),
 * which is reserved for admins / autoApprove.
 * Expired listings are revived with relistListingService.
 * Removal goes through deleteListingService.
 */
const OWNER_STATUS_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  draft: ["pending"],
  pending: ["draft"],
  active: ["draft", "reserved", "sold"],
  reserved: ["active", "sold"],
  sold: [],
  expired: [],
  removed: [],
};

/**
 * Currently active boost.
 * A boost is active when isBoosted = true and it has not expired.
 */
const activeBoostCondition = sql`(${listings.isBoosted} = true AND (${listings.boostExpiresAt} IS NULL OR ${listings.boostExpiresAt} > now()))`;

/** 1 for an active boost, 0 otherwise (used for ordering). */
const activeBoostRank = sql`CASE WHEN ${listings.isBoosted} = true AND (${listings.boostExpiresAt} IS NULL OR ${listings.boostExpiresAt} > now()) THEN 1 ELSE 0 END`;

/** Verification types that earn the seller a "Verified" badge. */
const VERIFIED_VERIFICATION_TYPES = ["seller", "business", "brand"] as const;

const sellerColumns = {
  id: true,
  fullName: true,
  avatarUrl: true,
  trustTier: true,
  ratingAvg: true,
  ratingCount: true,
  isPhoneVerified: true,
  createdAt: true,
} as const;

/**
 * Verified = the seller has an approved, unexpired verification
 * (looked up in the verifications table by the seller's user id)
 * of a type in VERIFIED_VERIFICATION_TYPES.
 */
const sellerIsVerifiedSql = (userId: SQLWrapper) =>
  sql<boolean>`EXISTS (
    SELECT 1 FROM "verifications" AS "v"
    WHERE "v"."user_id" = ${userId}
      AND "v"."status" = 'approved'
      AND "v"."type" IN (${sql.join(
        VERIFIED_VERIFICATION_TYPES.map((t) => sql`${t}`),
        sql`, `
      )})
      AND ("v"."expires_at" IS NULL OR "v"."expires_at" > now())
  )`;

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
      ? Math.min(100, Math.max(1, Math.floor(limit)))
      : 20;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

/**
 * Escapes LIKE wildcards so user input is matched literally.
 *
 * FIXED: pg `ILIKE` does not escape `%` or `_` unless you use
 *        `ESCAPE '\'`. This helper builds the raw escaped string;
 *        use `sqlPattern(term)` in the query so Postgres knows
 *        to treat the backslash as an escape.
 */
const escapeLike = (value: string): string => {
  return value.replace(/[\\%_]/g, "\\$&");
};

/**
 * Builds a `%term%` pattern string safe for use with `ILIKE ESCAPE '\'`.
 *
 * FIXED: use with raw `sql` template + `ESCAPE '\'`, NOT with
 *        drizzle's `ilike()`. Example:
 *
 *          sql`${listings.title} ILIKE ${pattern} ESCAPE '\\'`
 */
const sqlPattern = (value: string): string => {
  return `%${escapeLike(value)}%`;
};

/**
 * Converts a single value or an array into an array.
 */
const toArray = <T>(value: T | T[]): T[] => {
  return Array.isArray(value) ? value : [value];
};

/**
 * Checks whether the actor is an administrator.
 */
const isAdminActor = (actor: ListingActor): boolean => {
  return actor.role === "admin";
};

/**
 * Throws unless the actor is an administrator.
 */
const assertAdmin = (actor: ListingActor): void => {
  if (!isAdminActor(actor)) {
    throw new Error("Only administrators can perform this action");
  }
};

/**
 * Validates an http(s) URL.
 */
const isValidHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

/* ---------------------- Field validation ---------------------- */

const cleanTitle = (title: string): string => {
  const value = title?.trim();

  if (!value) {
    throw new Error("Listing title is required");
  }

  if (value.length < 3 || value.length > 255) {
    throw new Error("Listing title must be between 3 and 255 characters");
  }

  return value;
};

const cleanDescription = (description: string): string => {
  const value = description?.trim();

  if (!value) {
    throw new Error("Listing description is required");
  }

  if (value.length < 10 || value.length > 5000) {
    throw new Error(
      "Listing description must be between 10 and 5000 characters"
    );
  }

  return value;
};

const cleanPrice = (priceKes: number): number => {
  if (!Number.isInteger(priceKes)) {
    throw new Error("Price must be a whole number in KES");
  }

  if (priceKes < 0 || priceKes > MAX_PRICE_KES) {
    throw new Error(
      `Price must be between 0 and ${MAX_PRICE_KES.toLocaleString()} KES`
    );
  }

  return priceKes;
};

const cleanLocation = (
  location: string | null | undefined
): string | null | undefined => {
  if (location === undefined) return undefined;
  if (location === null || !location.trim()) return null;

  const value = location.trim();

  if (value.length > 255) {
    throw new Error("Location cannot exceed 255 characters");
  }

  return value;
};

/**
 * FIXED: Normalizes Kenyan phone numbers to 254XXXXXXXXX.
 *        Required for WhatsApp and M-Pesa integrations.
 */
const cleanPhone = (
  phone: string | null | undefined
): string | null | undefined => {
  if (phone === undefined) return undefined;
  if (phone === null || !phone.trim()) return null;

  let value = phone.replace(/[\s-]/g, "");

  // 07XXXXXXXX -> 2547XXXXXXXX
  if (/^0[17]\d{8}$/.test(value)) {
    value = "254" + value.slice(1);
  }
  // +2547XXXXXXXX -> 2547XXXXXXXX
  else if (/^\+254[17]\d{8}$/.test(value)) {
    value = value.slice(1);
  }
  // 7XXXXXXXX or 1XXXXXXXX -> 2547XXXXXXXX or 2541XXXXXXXX
  else if (/^[17]\d{8}$/.test(value)) {
    value = "254" + value;
  }

  if (!/^254[17]\d{8}$/.test(value)) {
    throw new Error("Please provide a valid Kenyan phone number");
  }

  return value;
};

const cleanMetadata = (
  metadata: Record<string, unknown> | null | undefined
): Record<string, unknown> | null | undefined => {
  if (metadata === undefined) return undefined;
  if (metadata === null) return null;

  if (typeof metadata !== "object" || Array.isArray(metadata)) {
    throw new Error("Listing metadata must be an object");
  }

  return metadata;
};

/**
 * Cleans, validates and orders listing images.
 *
 * - Removes blank URLs
 * - Rejects invalid URLs
 * - Enforces the image limit
 * - Re-numbers sortOrder from 0
 * - Guarantees exactly ONE cover image
 */
const normalizeImages = (images: ListingImageInput[]) => {
  const cleaned = images
    .map((image) => ({
      ...image,
      url: image.url?.trim() ?? "",
    }))
    .filter((image) => image.url.length > 0);

  if (cleaned.length > MAX_LISTING_IMAGES) {
    throw new Error(
      `A listing can have at most ${MAX_LISTING_IMAGES} images`
    );
  }

  cleaned.forEach((image) => {
    if (!isValidHttpUrl(image.url)) {
      throw new Error(`Invalid image URL: ${image.url}`);
    }
  });

  const coverIndex = Math.max(
    0,
    cleaned.findIndex((image) => image.isCover)
  );

  return cleaned.map((image, index) => ({
    url: image.url,
    sortOrder: index,
    isCover: index === coverIndex,
  }));
};

/* ---------------------- Lookups & guards ---------------------- */

/**
 * Finds a (non-deleted) listing or throws.
 */
const findListingOrThrow = async (
  id: string,
  includeDeleted = false
): Promise<TSelectListing> => {
  const listing = await db.query.listings.findFirst({
    where: includeDeleted
      ? eq(listings.id, id)
      : and(eq(listings.id, id), isNull(listings.deletedAt)),
  });

  if (!listing) {
    throw new Error("Listing not found");
  }

  return listing;
};

/**
 * Only the seller or an admin may modify a listing.
 */
const assertListingOwnerOrAdmin = (
  listing: TSelectListing,
  actor: ListingActor
): void => {
  if (listing.sellerId !== actor.id && !isAdminActor(actor)) {
    throw new Error("You do not have permission to modify this listing");
  }
};

/**
 * Sellers cannot edit sold, removed or expired listings.
 * Admins can edit anything.
 */
const assertListingEditable = (
  listing: TSelectListing,
  actor: ListingActor
): void => {
  if (isAdminActor(actor)) return;

  if (listing.status === "sold") {
    throw new Error("A sold listing can no longer be edited");
  }

  if (listing.status === "removed") {
    throw new Error("A removed listing cannot be edited");
  }

  if (listing.status === "expired") {
    throw new Error("This listing has expired. Relist it before editing");
  }
};

/**
 * A listing's category must exist, be active and be a
 * "marketplace" category.
 */
const assertValidListingCategory = async (
  categoryId: string
): Promise<void> => {
  const category = await db.query.categories.findFirst({
    where: eq(categories.id, categoryId),
    columns: {
      id: true,
      type: true,
      isActive: true,
    },
  });

  if (!category) {
    throw new Error("Category not found");
  }

  if (!category.isActive) {
    throw new Error("This category is not currently available");
  }

  if (category.type !== "marketplace") {
    throw new Error("Listings can only be posted in marketplace categories");
  }
};

/**
 * Resolves the category filter into a list of IDs
 * (the category plus all of its descendants by default).
 */
const resolveCategoryIds = async (
  filters: Partial<ListListingsFilters>
): Promise<string[] | undefined> => {
  if (!filters.categoryId) return undefined;

  if (filters.includeSubcategories === false) {
    return [filters.categoryId];
  }

  return getCategoryAndDescendantIdsService(filters.categoryId);
};

/* ---------------------- Query builders ---------------------- */

/**
 * Builds reusable listing filters.
 *
 * FIXED: search and location use `ILIKE ... ESCAPE '\'`
 *        so `%` and `_` in user input are matched literally.
 */
const buildListingConditions = (
  filters: Partial<ListListingsFilters>,
  categoryIds?: string[]
): SQL[] => {
  const conditions: SQL[] = [];

  const {
    search,
    campusId,
    sellerId,
    status,
    condition,
    minPriceKes,
    maxPriceKes,
    isNegotiable,
    isBoosted,
    location,
    createdAfter,
    excludeId,
    publicOnly,
    includeDeleted,
  } = filters;

  if (!includeDeleted) {
    conditions.push(isNull(listings.deletedAt));
  }

  if (search?.trim()) {
    const pattern = sqlPattern(search.trim());

    const searchCondition = or(
      sql`${listings.title} ILIKE ${pattern} ESCAPE '\\'`,
      sql`${listings.description} ILIKE ${pattern} ESCAPE '\\'`,
      sql`${listings.location} ILIKE ${pattern} ESCAPE '\\'`
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (campusId) {
    conditions.push(eq(listings.campusId, campusId));
  }

  if (categoryIds && categoryIds.length > 0) {
    conditions.push(inArray(listings.categoryId, categoryIds));
  }

  if (sellerId) {
    conditions.push(eq(listings.sellerId, sellerId));
  }

  if (status) {
    conditions.push(inArray(listings.status, toArray(status)));
  }

  if (publicOnly) {
    conditions.push(inArray(listings.status, PUBLIC_LISTING_STATUSES));
  }

  if (condition) {
    conditions.push(inArray(listings.condition, toArray(condition)));
  }

  if (minPriceKes !== undefined) {
    conditions.push(gte(listings.priceKes, minPriceKes));
  }

  if (maxPriceKes !== undefined) {
    conditions.push(lte(listings.priceKes, maxPriceKes));
  }

  if (isNegotiable !== undefined) {
    conditions.push(eq(listings.isNegotiable, isNegotiable));
  }

  if (isBoosted === true) {
    conditions.push(activeBoostCondition);
  }

  if (location?.trim()) {
    const pattern = sqlPattern(location.trim());
    conditions.push(
      sql`${listings.location} ILIKE ${pattern} ESCAPE '\\'`
    );
  }

  if (createdAfter) {
    conditions.push(gte(listings.createdAt, createdAfter));
  }

  if (excludeId) {
    conditions.push(ne(listings.id, excludeId));
  }

  return conditions;
};

/**
 * Returns a safe sorting column.
 */
const getListingSortColumn = (
  sortBy: ListingSortBy = "createdAt"
) => {
  const columns = {
    createdAt: listings.createdAt,
    updatedAt: listings.updatedAt,
    priceKes: listings.priceKes,
    viewCount: listings.viewCount,
    favoriteCount: listings.favoriteCount,
    title: listings.title,
  };

  return columns[sortBy] ?? listings.createdAt;
};

/**
 * Builds the ORDER BY list.
 *
 * FIXED: boostedFirst is skipped when sortBy === "title", so
 *        a user who explicitly asks for A→Z gets A→Z.
 */
const getListingOrderBy = (
  filters: Partial<ListListingsFilters>
): SQL[] => {
  const sortBy = filters.sortBy ?? "createdAt";
  const sortColumn = getListingSortColumn(sortBy);

  const direction =
    filters.sortOrder ??
    (sortBy === "title" || sortBy === "priceKes" ? "asc" : "desc");

  const orderBy: SQL[] = [];

  if (filters.boostedFirst && sortBy !== "title") {
    orderBy.push(desc(activeBoostRank));
  }

  orderBy.push(direction === "asc" ? asc(sortColumn) : desc(sortColumn));

  if (sortBy !== "createdAt") {
    orderBy.push(desc(listings.createdAt));
  }

  return orderBy;
};

/**
 * Loads listing cards (seller, category and cover image).
 */
const findListingCards = (
  where: SQL | undefined,
  orderBy: SQL[],
  limit?: number,
  offset?: number
): Promise<ListingCard[]> => {
  return db.query.listings.findMany({
    where,
    orderBy,
    limit,
    offset,
    with: {
      seller: {
        columns: sellerColumns,
        extras: (fields) => ({
          isVerified: sellerIsVerifiedSql(fields.id).as("is_verified"),
        }),
      },
      category: {
        columns: {
          id: true,
          name: true,
          slug: true,
          parentId: true,
        },
      },
      images: {
        orderBy: [desc(listingImages.isCover), asc(listingImages.sortOrder)],
        limit: 1,
      },
    },
  });
};

/**
 * Loads one listing with seller, campus, category and all images.
 */
const findListingDetails = (
  where: SQL | undefined
): Promise<ListingDetails | undefined> => {
  return db.query.listings.findFirst({
    where,
    with: {
      seller: {
        columns: sellerColumns,
        extras: (fields) => ({
          isVerified: sellerIsVerifiedSql(fields.id).as("is_verified"),
        }),
      },
      campus: {
        columns: {
          id: true,
          name: true,
          slug: true,
          county: true,
          town: true,
        },
      },
      category: {
        columns: {
          id: true,
          name: true,
          slug: true,
          parentId: true,
        },
      },
      images: {
        orderBy: [desc(listingImages.isCover), asc(listingImages.sortOrder)],
      },
    },
  });
};

/* =========================================================
   LISTING — CREATE
   ========================================================= */

/**
 * Creates a new listing together with its images.
 *
 * Features:
 * - Validates title, description, price, phone numbers and metadata.
 * - Checks the seller exists and is active.
 * - Checks the campus exists and is active.
 * - FIXED: Enforces that non-admin sellers can only post to
 *          their own campus.
 * - Checks the category is an active marketplace category.
 * - Limits open listings per seller.
 * - Blocks duplicate titles posted within 24 hours (exact match).
 * - Defaults contact phone to the seller's phone.
 * - Saves the listing and images in ONE transaction.
 * - Guarantees exactly one cover image.
 *
 * Status:
 * - "draft"   when requested
 * - "pending" by default (awaits admin approval)
 * - "active"  when options.autoApprove is true
 *
 * FIXED: `options.actor` is required.
 */
export const createListingService = async (
  payload: CreateListingPayload,
  images: ListingImageInput[] = [],
  options: CreateListingOptions
): Promise<ListingDetails> => {
  const title = cleanTitle(payload.title);
  const description = cleanDescription(payload.description);
  const priceKes = cleanPrice(payload.priceKes);
  const location = cleanLocation(payload.location);
  const contactPhone = cleanPhone(payload.contactPhone);
  const contactWhatsapp = cleanPhone(payload.contactWhatsapp);
  const metadata = cleanMetadata(payload.metadata);
  const normalizedImages = normalizeImages(images);

  const seller = await db.query.users.findFirst({
    where: and(
      eq(users.id, payload.sellerId),
      isNull(users.deletedAt)
    ),
    columns: {
      id: true,
      campusId: true,     // FIXED: need campusId for the campus check
      phone: true,
      isActive: true,
    },
  });

  if (!seller) {
    throw new Error("Seller not found");
  }

  if (!seller.isActive) {
    throw new Error("Your account is not active and cannot post listings");
  }

  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, payload.campusId),
    columns: {
      id: true,
      isActive: true,
    },
  });

  if (!campus || !campus.isActive) {
    throw new Error("Campus not found or currently unavailable");
  }

  // FIXED: non-admin sellers can only post to their own campus.
  if (!isAdminActor(options.actor) && seller.campusId !== payload.campusId) {
    throw new Error("You can only post listings for your own campus");
  }

  if (payload.categoryId) {
    await assertValidListingCategory(payload.categoryId);
  }

  const [openListings] = await db
    .select({ total: count() })
    .from(listings)
    .where(
      and(
        eq(listings.sellerId, payload.sellerId),
        isNull(listings.deletedAt),
        inArray(listings.status, OPEN_LISTING_STATUSES)
      )
    );

  if (Number(openListings?.total ?? 0) >= MAX_OPEN_LISTINGS_PER_SELLER) {
    throw new Error(
      `You have reached the limit of ${MAX_OPEN_LISTINGS_PER_SELLER} open listings. Remove or sell some before posting more`
    );
  }

  const duplicateSince = new Date(
    Date.now() - DUPLICATE_WINDOW_HOURS * 60 * 60 * 1000
  );

  // FIXED: exact match on title (was `ilike` which broke with %/_).
  const duplicate = await db.query.listings.findFirst({
    where: and(
      eq(listings.sellerId, payload.sellerId),
      eq(listings.title, title),
      isNull(listings.deletedAt),
      inArray(listings.status, OPEN_LISTING_STATUSES),
      gte(listings.createdAt, duplicateSince)
    ),
    columns: {
      id: true,
    },
  });

  if (duplicate) {
    throw new Error(
      "You already posted a listing with this title recently. Edit the existing listing instead"
    );
  }

  const requestedStatus = payload.status ?? "pending";

  // Auto-approve only upgrades "pending" to "active".
  // A client asking for "draft" is respected — draft means "private",
  // not "waiting for review".
  const status: ListingStatus =
    requestedStatus === "pending" && options.autoApprove
      ? "active"
      : requestedStatus;

  const created = await db.transaction(async (tx) => {
    const [newListing] = await tx
      .insert(listings)
      .values({
        sellerId: payload.sellerId,
        campusId: payload.campusId,
        categoryId: payload.categoryId ?? null,
        title,
        description,
        priceKes,
        isNegotiable: payload.isNegotiable ?? true,
        condition: payload.condition ?? null,
        status,
        location: location ?? null,
        contactPhone: contactPhone ?? seller.phone,
        contactWhatsapp: contactWhatsapp ?? null,
        metadata: metadata ?? null,
      })
      .returning();

    if (!newListing) {
      throw new Error("Failed to create listing");
    }

    if (normalizedImages.length > 0) {
      await tx.insert(listingImages).values(
        normalizedImages.map((image) => ({
          listingId: newListing.id,
          ...image,
        }))
      );
    }

    return newListing;
  });

  const details = await findListingDetails(eq(listings.id, created.id));

  if (!details) {
    throw new Error("Failed to load the created listing");
  }

  return details;
};

/* =========================================================
   LISTING — READ BY ID
   ========================================================= */

/**
 * Retrieves a plain listing row by UUID.
 *
 * Excludes soft-deleted listings unless includeDeleted is true.
 * Useful for internal checks and admin tools.
 */
export const getListingByIdService = async (
  id: string,
  includeDeleted = false
): Promise<TSelectListing | undefined> => {
  return db.query.listings.findFirst({
    where: includeDeleted
      ? eq(listings.id, id)
      : and(eq(listings.id, id), isNull(listings.deletedAt)),
  });
};

/**
 * Retrieves full listing details by UUID:
 * seller, campus, category and all images.
 *
 * Includes every status (admin / owner use).
 */
export const getListingDetailsByIdService = async (
  id: string,
  includeDeleted = false
): Promise<ListingDetails | undefined> => {
  return findListingDetails(
    includeDeleted
      ? eq(listings.id, id)
      : and(eq(listings.id, id), isNull(listings.deletedAt))
  );
};

/**
 * Retrieves full listing details for the public.
 *
 * Only active, reserved and sold listings are visible.
 * Drafts, pending, expired, removed and deleted listings
 * are hidden.
 */
export const getPublicListingDetailsByIdService = async (
  id: string
): Promise<ListingDetails | undefined> => {
  return findListingDetails(
    and(
      eq(listings.id, id),
      isNull(listings.deletedAt),
      inArray(listings.status, PUBLIC_LISTING_STATUSES)
    )
  );
};

/**
 * Retrieves full listing details for the listing's owner.
 *
 * Admins can open any listing; sellers only their own.
 */
export const getListingDetailsForActorService = async (
  id: string,
  actor: ListingActor
): Promise<ListingDetails> => {
  const details = await findListingDetails(
    and(eq(listings.id, id), isNull(listings.deletedAt))
  );

  if (!details) {
    throw new Error("Listing not found");
  }

  if (details.sellerId !== actor.id && !isAdminActor(actor)) {
    throw new Error("You do not have permission to view this listing");
  }

  return details;
};

/**
 * Retrieves several public listing cards by ID.
 *
 * Keeps the order of the IDs you pass in.
 * Useful for saved items / favorites.
 */
export const getListingsByIdsService = async (
  ids: string[],
  publicOnly = true
): Promise<ListingCard[]> => {
  const uniqueIds = [...new Set(ids)].slice(0, 100);

  if (uniqueIds.length === 0) {
    return [];
  }

  const conditions: SQL[] = [
    inArray(listings.id, uniqueIds),
    isNull(listings.deletedAt),
  ];

  if (publicOnly) {
    conditions.push(inArray(listings.status, PUBLIC_LISTING_STATUSES));
  }

  const rows = await findListingCards(and(...conditions), [
    desc(listings.createdAt),
  ]);

  const rowMap = new Map(rows.map((row) => [row.id, row]));

  return uniqueIds
    .map((id) => rowMap.get(id))
    .filter((row): row is ListingCard => Boolean(row));
};

/* =========================================================
   LISTING — VIEW COUNT
   ========================================================= */

/**
 * Increments a listing's view counter.
 *
 * - Atomic (no read-modify-write race).
 * - Only counts publicly visible listings.
 * - Does not count the seller viewing their own listing.
 *
 * Returns true when the counter was incremented.
 */
export const incrementListingViewCountService = async (
  id: string,
  viewerId?: string
): Promise<boolean> => {
  const conditions: SQL[] = [
    eq(listings.id, id),
    isNull(listings.deletedAt),
    inArray(listings.status, PUBLIC_LISTING_STATUSES),
  ];

  if (viewerId) {
    conditions.push(ne(listings.sellerId, viewerId));
  }

  const result = await db
    .update(listings)
    .set({
      viewCount: sql`${listings.viewCount} + 1`,
    })
    .where(and(...conditions))
    .returning({ id: listings.id });

  return result.length > 0;
};

/* =========================================================
   LISTING — LIST ALL / SEARCH / FILTER / PAGINATION
   ========================================================= */

/**
 * Retrieves listings with:
 *
 * - Search by title, description or location
 * - Campus filtering
 * - Category filtering (including child categories)
 * - Seller filtering
 * - Status and condition filtering
 * - Price range filtering
 * - Negotiable / boosted filtering
 * - Location and date filtering
 * - Pagination
 * - Sorting (with optional boosted-first ordering)
 *
 * Returns listing cards (seller, category, cover image).
 *
 * Admins can retrieve every status.
 * Public endpoints should use getPublicListingsService.
 */
export const listListingsService = async (
  filters: ListListingsFilters = {}
): Promise<PaginatedListings> => {
  const {
    page,
    limit,
    offset,
  } = normalizePagination(
    filters.page,
    filters.limit
  );

  const categoryIds = await resolveCategoryIds(filters);

  const conditions = buildListingConditions(filters, categoryIds);

  const whereCondition =
    conditions.length > 0
      ? and(...conditions)
      : undefined;

  const [data, totalResult] = await Promise.all([
    findListingCards(
      whereCondition,
      getListingOrderBy(filters),
      limit,
      offset
    ),

    db
      .select({
        total: count(),
      })
      .from(listings)
      .where(whereCondition),
  ]);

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

/* =========================================================
   LISTING — PUBLIC FEED
   ========================================================= */

/**
 * Retrieves the public marketplace feed.
 *
 * - Only ACTIVE listings
 * - Boosted listings first (unless boostedFirst is false)
 *
 * Useful for:
 * - Home feed
 * - Category pages
 * - Campus marketplace pages
 */
export const getPublicListingsService = async (
  filters: Omit<ListListingsFilters, "status" | "publicOnly" | "includeDeleted"> = {}
): Promise<PaginatedListings> => {
  return listListingsService({
    ...filters,
    status: "active",
    boostedFirst: filters.boostedFirst ?? true,
  });
};

/**
 * Searches the public marketplace.
 *
 * FIXED: search only returns ACTIVE listings (not sold).
 *        Previously this went through getPublicListingsService,
 *        which includes sold. Sellers searching for a product
 *        don't want to see "SOLD" items cluttering results.
 */
export const searchListingsService = async (
  search: string,
  filters: Omit<ListListingsFilters, "search" | "status" | "publicOnly" | "includeDeleted"> = {}
): Promise<PaginatedListings> => {
  if (!search.trim()) {
    throw new Error("Search term is required");
  }

  return listListingsService({
    ...filters,
    search,
    status: "active",
    includeDeleted: false,
    boostedFirst: true,
  });
};

/**
 * Retrieves active listings for a campus.
 */
export const getListingsByCampusService = async (
  campusId: string,
  filters: Omit<ListListingsFilters, "campusId" | "status" | "publicOnly" | "includeDeleted"> = {}
): Promise<PaginatedListings> => {
  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, campusId),
    columns: { id: true },
  });

  if (!campus) {
    throw new Error("Campus not found");
  }

  return getPublicListingsService({
    ...filters,
    campusId,
  });
};

/**
 * Retrieves active listings in a category (and its child categories).
 */
export const getListingsByCategoryService = async (
  categoryId: string,
  filters: Omit<ListListingsFilters, "categoryId" | "status" | "publicOnly" | "includeDeleted"> = {}
): Promise<PaginatedListings> => {
  return getPublicListingsService({
    ...filters,
    categoryId,
  });
};

/* =========================================================
   LISTING — SELLER LISTINGS
   ========================================================= */

/**
 * Retrieves a seller's listings for their own dashboard.
 *
 * Includes every status except soft-deleted listings.
 */
export const getMyListingsService = async (
  sellerId: string,
  filters: Omit<ListListingsFilters, "sellerId" | "includeDeleted"> = {}
): Promise<PaginatedListings> => {
  return listListingsService({
    ...filters,
    sellerId,
  });
};

/**
 * Retrieves a seller's PUBLIC listings (seller profile page).
 *
 * Only active listings are shown.
 */
export const getSellerPublicListingsService = async (
  sellerId: string,
  filters: Omit<ListListingsFilters, "sellerId" | "status" | "publicOnly" | "includeDeleted"> = {}
): Promise<PaginatedListings> => {
  const seller = await db.query.users.findFirst({
    where: and(eq(users.id, sellerId), isNull(users.deletedAt)),
    columns: { id: true },
  });

  if (!seller) {
    throw new Error("Seller not found");
  }

  return listListingsService({
    ...filters,
    sellerId,
    status: "active",
  });
};

/* =========================================================
   LISTING — MODERATION QUEUE
   ========================================================= */

/**
 * Retrieves listings waiting for admin approval.
 *
 * Oldest first, so the longest-waiting listings are reviewed first.
 */
export const getPendingListingsService = async (
  filters: Omit<ListListingsFilters, "status" | "publicOnly"> = {}
): Promise<PaginatedListings> => {
  return listListingsService({
    ...filters,
    status: "pending",
    sortBy: "createdAt",
    sortOrder: "asc",
    boostedFirst: false,
  });
};

/* =========================================================
   LISTING — FEATURED / LATEST / POPULAR / RELATED
   ========================================================= */

/**
 * Retrieves listings with a currently active boost.
 *
 * Useful for "Featured" carousels.
 */
export const getBoostedListingsService = async (
  campusId?: string,
  limit = 10
): Promise<ListingCard[]> => {
  const conditions: SQL[] = [
    isNull(listings.deletedAt),
    eq(listings.status, "active"),
    activeBoostCondition,
  ];

  if (campusId) {
    conditions.push(eq(listings.campusId, campusId));
  }

  return findListingCards(
    and(...conditions),
    [desc(listings.createdAt)],
    Math.min(50, Math.max(1, limit))
  );
};

/**
 * Retrieves the newest active listings.
 */
export const getLatestListingsService = async (
  campusId?: string,
  limit = 12
): Promise<ListingCard[]> => {
  const result = await listListingsService({
    campusId,
    status: "active",
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: Math.min(50, Math.max(1, limit)),
    page: 1,
  });

  return result.data;
};

/**
 * Retrieves the most popular active listings.
 *
 * Popularity = views + (favorites x 3).
 */
export const getPopularListingsService = async (
  campusId?: string,
  limit = 12
): Promise<ListingCard[]> => {
  const conditions: SQL[] = [
    isNull(listings.deletedAt),
    eq(listings.status, "active"),
  ];

  if (campusId) {
    conditions.push(eq(listings.campusId, campusId));
  }

  return findListingCards(
    and(...conditions),
    [
      desc(sql`${listings.viewCount} + ${listings.favoriteCount} * 3`),
      desc(listings.createdAt),
    ],
    Math.min(50, Math.max(1, limit))
  );
};

/**
 * Retrieves listings related to a given listing.
 *
 * Same campus and same category, newest first,
 * excluding the listing itself.
 *
 * FIXED: If the same-campus pool has fewer than `limit` results,
 *        the gap is filled with same-category listings from
 *        other campuses. This prevents an empty "Related" row
 *        on small campuses.
 */
export const getRelatedListingsService = async (
  listingId: string,
  limit = 8
): Promise<ListingCard[]> => {
  const listing = await findListingOrThrow(listingId);

  if (!listing.categoryId) {
    return [];
  }

  const local = await listListingsService({
    campusId: listing.campusId,
    categoryId: listing.categoryId,
    includeSubcategories: false,
    status: "active",
    excludeId: listing.id,
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: Math.min(24, Math.max(1, limit)),
    page: 1,
  });

  if (local.data.length >= limit) {
    return local.data;
  }

  // Fallback — fill the gap from other campuses.
  const global = await listListingsService({
    categoryId: listing.categoryId,
    includeSubcategories: false,
    status: "active",
    excludeId: listing.id,
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: limit - local.data.length,
    page: 1,
  });

  return [...local.data, ...global.data];
};

/* =========================================================
   LISTING — UPDATE
   ========================================================= */

/**
 * Updates listing information.
 *
 * Supports:
 * - Title
 * - Description
 * - Price and negotiable flag
 * - Condition
 * - Category
 * - Location
 * - Contact phone / WhatsApp
 * - Metadata
 *
 * Prevents:
 * - Updating a nonexistent listing.
 * - Editing a listing you do not own (unless admin).
 * - Editing sold, removed or expired listings (unless admin).
 * - Changing protected fields (seller, campus, status, counters, boosts).
 *
 * With options.requireReapproval, a seller who changes the title,
 * description or category of an ACTIVE listing sends it back to
 * "pending" for re-approval.
 */
export const updateListingService = async (
  id: string,
  actor: ListingActor,
  updates: UpdateListingPayload,
  options: UpdateListingOptions = {}
): Promise<ListingDetails> => {
  const listing = await findListingOrThrow(id);

  assertListingOwnerOrAdmin(listing, actor);
  assertListingEditable(listing, actor);

  if (Object.keys(updates).length === 0) {
    throw new Error("No listing information provided for update");
  }

  const changes: Partial<TInsertListing> = {};

  if (updates.title !== undefined) {
    changes.title = cleanTitle(updates.title);
  }

  if (updates.description !== undefined) {
    changes.description = cleanDescription(updates.description);
  }

  if (updates.priceKes !== undefined) {
    changes.priceKes = cleanPrice(updates.priceKes);
  }

  if (updates.isNegotiable !== undefined) {
    changes.isNegotiable = updates.isNegotiable;
  }

  if (updates.condition !== undefined) {
    changes.condition = updates.condition;
  }

  if (updates.categoryId !== undefined) {
    if (updates.categoryId !== null) {
      await assertValidListingCategory(updates.categoryId);
    }
    changes.categoryId = updates.categoryId;
  }

  const location = cleanLocation(updates.location);
  if (location !== undefined) changes.location = location;

  const contactPhone = cleanPhone(updates.contactPhone);
  if (contactPhone !== undefined) changes.contactPhone = contactPhone;

  const contactWhatsapp = cleanPhone(updates.contactWhatsapp);
  if (contactWhatsapp !== undefined) changes.contactWhatsapp = contactWhatsapp;

  const metadata = cleanMetadata(updates.metadata);
  if (metadata !== undefined) changes.metadata = metadata;

  const contentChanged =
    (changes.title !== undefined && changes.title !== listing.title) ||
    (changes.description !== undefined &&
      changes.description !== listing.description) ||
    (changes.categoryId !== undefined &&
      changes.categoryId !== listing.categoryId);

  if (
    options.requireReapproval &&
    !isAdminActor(actor) &&
    listing.status === "active" &&
    contentChanged
  ) {
    changes.status = "pending";
  }

  const [updatedListing] = await db
    .update(listings)
    .set(changes)
    .where(eq(listings.id, id))
    .returning();

  if (!updatedListing) {
    throw new Error("Failed to update listing");
  }

  const details = await findListingDetails(eq(listings.id, id));

  if (!details) {
    throw new Error("Failed to load the updated listing");
  }

  return details;
};

/**
 * Updates only the price of a listing.
 *
 * Handy for quick "drop the price" actions.
 */
export const updateListingPriceService = async (
  id: string,
  actor: ListingActor,
  priceKes: number,
  isNegotiable?: boolean
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  assertListingOwnerOrAdmin(listing, actor);
  assertListingEditable(listing, actor);

  const changes: Partial<TInsertListing> = {
    priceKes: cleanPrice(priceKes),
  };

  if (isNegotiable !== undefined) {
    changes.isNegotiable = isNegotiable;
  }

  const [updatedListing] = await db
    .update(listings)
    .set(changes)
    .where(eq(listings.id, id))
    .returning();

  if (!updatedListing) {
    throw new Error("Failed to update listing price");
  }

  return updatedListing;
};

/* =========================================================
   LISTING — STATUS MANAGEMENT
   ========================================================= */

/**
 * Changes a listing's status.
 *
 * Sellers may only make the transitions in OWNER_STATUS_TRANSITIONS:
 *   draft    -> pending
 *   pending  -> draft
 *   active   -> draft | reserved | sold
 *   reserved -> active | sold
 *
 * Admins may move a listing to any other status.
 *
 * Side effects:
 * - soldAt is set when marked sold and cleared when un-sold.
 * - When an admin removes someone else's listing, a moderation
 *   action ("remove_listing") is recorded and the reason is stored
 *   in the listing metadata.
 * - With options.autoApprove, "pending" becomes "active".
 */
export const changeListingStatusService = async (
  id: string,
  newStatus: ListingStatus,
  actor: ListingActor,
  options: ChangeListingStatusOptions = {}
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  assertListingOwnerOrAdmin(listing, actor);

  if (listing.status === newStatus) {
    throw new Error(`This listing is already ${newStatus}`);
  }

  const admin = isAdminActor(actor);

  if (
    !admin &&
    !OWNER_STATUS_TRANSITIONS[listing.status].includes(newStatus)
  ) {
    throw new Error(
      `A ${listing.status} listing cannot be changed to ${newStatus}`
    );
  }

  const targetStatus: ListingStatus =
    newStatus === "pending" && options.autoApprove ? "active" : newStatus;

  const changes: Partial<TInsertListing> = {
    status: targetStatus,
  };

  if (targetStatus === "sold") {
    changes.soldAt = new Date();
  } else if (listing.status === "sold") {
    changes.soldAt = null;
  }

  const adminRemovedOthersListing =
    admin && targetStatus === "removed" && listing.sellerId !== actor.id;

  if (adminRemovedOthersListing) {
    changes.metadata = {
      ...(listing.metadata ?? {}),
      moderation: {
        removedById: actor.id,
        removedAt: new Date().toISOString(),
        reason: options.reason ?? null,
      },
    };
  }

  return db.transaction(async (tx) => {
    const [updatedListing] = await tx
      .update(listings)
      .set(changes)
      .where(eq(listings.id, id))
      .returning();

    if (!updatedListing) {
      throw new Error("Failed to update listing status");
    }

    if (adminRemovedOthersListing) {
      await tx.insert(moderationActions).values({
        adminId: actor.id,
        actionType: "remove_listing",
        targetUserId: listing.sellerId,
        targetListingId: listing.id,
        notes: options.reason ?? null,
        metadata: {
          previousStatus: listing.status,
        },
      });
    }

    return updatedListing;
  });
};

/**
 * Sends a draft listing for admin approval (draft -> pending).
 *
 * With options.autoApprove it is published immediately.
 */
export const submitListingForReviewService = async (
  id: string,
  actor: ListingActor,
  options: { autoApprove?: boolean } = {}
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  if (listing.status !== "draft") {
    throw new Error("Only draft listings can be submitted for review");
  }

  return changeListingStatusService(id, "pending", actor, options);
};

/**
 * Takes an active listing offline (active -> draft).
 */
export const unpublishListingService = async (
  id: string,
  actor: ListingActor
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  if (listing.status !== "active") {
    throw new Error("Only active listings can be unpublished");
  }

  return changeListingStatusService(id, "draft", actor);
};

/**
 * Marks a listing as reserved for a buyer (active -> reserved).
 */
export const markListingAsReservedService = async (
  id: string,
  actor: ListingActor
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  if (listing.status !== "active") {
    throw new Error("Only active listings can be reserved");
  }

  return changeListingStatusService(id, "reserved", actor);
};

/**
 * Makes a reserved listing available again (reserved -> active).
 */
export const markListingAsAvailableService = async (
  id: string,
  actor: ListingActor
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  if (listing.status !== "reserved") {
    throw new Error("Only reserved listings can be made available again");
  }

  return changeListingStatusService(id, "active", actor);
};

/**
 * Marks a listing as sold (active | reserved -> sold).
 *
 * Sets soldAt.
 */
export const markListingAsSoldService = async (
  id: string,
  actor: ListingActor
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  if (listing.status !== "active" && listing.status !== "reserved") {
    throw new Error("Only active or reserved listings can be marked as sold");
  }

  return changeListingStatusService(id, "sold", actor);
};

/**
 * Approves a pending listing (admin only).
 */
export const approveListingService = async (
  id: string,
  admin: ListingActor
): Promise<TSelectListing> => {
  assertAdmin(admin);

  const listing = await findListingOrThrow(id);

  if (listing.status !== "pending") {
    throw new Error("Only pending listings can be approved");
  }

  return changeListingStatusService(id, "active", admin);
};

/**
 * Rejects a pending listing (admin only).
 *
 * A reason is required. It is stored with the moderation record
 * so it can be shown to the seller.
 */
export const rejectListingService = async (
  id: string,
  admin: ListingActor,
  reason: string
): Promise<TSelectListing> => {
  assertAdmin(admin);

  if (!reason?.trim() || reason.trim().length < 3) {
    throw new Error("A reason is required to reject a listing");
  }

  const listing = await findListingOrThrow(id);

  if (listing.status !== "pending") {
    throw new Error("Only pending listings can be rejected");
  }

  return changeListingStatusService(id, "removed", admin, {
    reason: reason.trim(),
  });
};

/**
 * Approves many pending listings at once (admin only).
 *
 * Returns the IDs that were approved. Listings that are not
 * pending (or do not exist) are skipped.
 */
export const approveListingsBulkService = async (
  ids: string[],
  admin: ListingActor
): Promise<{ approved: number; ids: string[] }> => {
  assertAdmin(admin);

  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length === 0) {
    throw new Error("At least one listing ID is required");
  }

  if (uniqueIds.length > 100) {
    throw new Error("You cannot approve more than 100 listings at once");
  }

  const result = await db
    .update(listings)
    .set({ status: "active" })
    .where(
      and(
        inArray(listings.id, uniqueIds),
        eq(listings.status, "pending"),
        isNull(listings.deletedAt)
      )
    )
    .returning({ id: listings.id });

  return {
    approved: result.length,
    ids: result.map((row) => row.id),
  };
};

/**
 * Relists an expired listing (expired -> active).
 *
 * The listing is bumped to the top of the feed by resetting
 * createdAt, which also restarts its expiry clock.
 */
export const relistListingService = async (
  id: string,
  actor: ListingActor
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  assertListingOwnerOrAdmin(listing, actor);

  if (listing.status !== "expired") {
    throw new Error("Only expired listings can be relisted");
  }

  const [relisted] = await db
    .update(listings)
    .set({
      status: "active",
      createdAt: new Date(),
    })
    .where(eq(listings.id, id))
    .returning();

  if (!relisted) {
    throw new Error("Failed to relist listing");
  }

  return relisted;
};

/* =========================================================
   LISTING — EXPIRY (CRON / SCHEDULED JOBS)
   ========================================================= */

/**
 * Expires active listings older than the listing lifetime.
 *
 * Run on a schedule (for example, daily).
 * Reserved listings are never expired automatically.
 *
 * Returns the number of listings expired.
 */
export const expireOutdatedListingsService = async (
  days: number = LISTING_LIFETIME_DAYS
): Promise<number> => {
  if (!Number.isFinite(days) || days < 1) {
    throw new Error("Expiry period must be at least 1 day");
  }

  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const result = await db
    .update(listings)
    .set({ status: "expired" })
    .where(
      and(
        eq(listings.status, "active"),
        isNull(listings.deletedAt),
        lt(listings.createdAt, cutoff)
      )
    )
    .returning({ id: listings.id });

  return result.length;
};

/* =========================================================
   LISTING — BOOSTS
   ========================================================= */

/**
 * Activates a boost on a listing.
 *
 * Called by the boosts / payments module after a successful payment.
 * Only active listings can be boosted.
 *
 * NOTE: If a boost already exists, this call EXTENDS it
 * (new expiry overrides old). Payments module is responsible
 * for charging correctly for extensions.
 */
export const activateListingBoostService = async (
  id: string,
  boostExpiresAt: Date
): Promise<TSelectListing> => {
  if (!(boostExpiresAt instanceof Date) || Number.isNaN(boostExpiresAt.getTime())) {
    throw new Error("A valid boost expiry date is required");
  }

  if (boostExpiresAt.getTime() <= Date.now()) {
    throw new Error("Boost expiry date must be in the future");
  }

  const listing = await findListingOrThrow(id);

  if (listing.status !== "active") {
    throw new Error("Only active listings can be boosted");
  }

  const [boosted] = await db
    .update(listings)
    .set({
      isBoosted: true,
      boostExpiresAt,
    })
    .where(eq(listings.id, id))
    .returning();

  if (!boosted) {
    throw new Error("Failed to boost listing");
  }

  return boosted;
};

/**
 * Removes a boost from a listing.
 */
export const removeListingBoostService = async (
  id: string
): Promise<TSelectListing> => {
  await findListingOrThrow(id);

  const [updated] = await db
    .update(listings)
    .set({
      isBoosted: false,
      boostExpiresAt: null,
    })
    .where(eq(listings.id, id))
    .returning();

  if (!updated) {
    throw new Error("Failed to remove listing boost");
  }

  return updated;
};

/**
 * Switches off boosts that have passed their expiry date.
 *
 * Run on a schedule (for example, every hour).
 * Returns the number of boosts expired.
 */
export const expireListingBoostsService = async (): Promise<number> => {
  const result = await db
    .update(listings)
    .set({ isBoosted: false })
    .where(
      and(
        eq(listings.isBoosted, true),
        isNotNull(listings.boostExpiresAt),
        lt(listings.boostExpiresAt, new Date())
      )
    )
    .returning({ id: listings.id });

  return result.length;
};

/* =========================================================
   LISTING — FAVORITE COUNTER
   ========================================================= */

/**
 * Increments a listing's favorite counter.
 *
 * Called by the saved-items module when a user saves a listing.
 */
export const incrementListingFavoriteCountService = async (
  id: string
): Promise<void> => {
  const result = await db
    .update(listings)
    .set({
      favoriteCount: sql`${listings.favoriteCount} + 1`,
    })
    .where(and(eq(listings.id, id), isNull(listings.deletedAt)))
    .returning({ id: listings.id });

  if (result.length === 0) {
    throw new Error("Listing not found");
  }
};

/**
 * Decrements a listing's favorite counter (never below 0).
 *
 * Called by the saved-items module when a user un-saves a listing.
 */
export const decrementListingFavoriteCountService = async (
  id: string
): Promise<void> => {
  await db
    .update(listings)
    .set({
      favoriteCount: sql`GREATEST(${listings.favoriteCount} - 1, 0)`,
    })
    .where(eq(listings.id, id));
};

/* =========================================================
   LISTING — IMAGES
   ========================================================= */

/**
 * Retrieves a listing's images (cover image first).
 */
export const getListingImagesService = async (
  listingId: string
): Promise<TSelectListingImage[]> => {
  return db
    .select()
    .from(listingImages)
    .where(eq(listingImages.listingId, listingId))
    .orderBy(desc(listingImages.isCover), asc(listingImages.sortOrder));
};

/**
 * Adds images to an existing listing.
 *
 * - Enforces the image limit.
 * - If an incoming image is flagged as the cover, it replaces the
 *   current cover.
 * - If the listing has no cover yet, the first new image becomes it.
 */
export const addListingImagesService = async (
  listingId: string,
  actor: ListingActor,
  images: ListingImageInput[]
): Promise<TSelectListingImage[]> => {
  const listing = await findListingOrThrow(listingId);

  assertListingOwnerOrAdmin(listing, actor);
  assertListingEditable(listing, actor);

  const incoming = images
    .map((image) => ({ ...image, url: image.url?.trim() ?? "" }))
    .filter((image) => image.url.length > 0);

  if (incoming.length === 0) {
    throw new Error("At least one image is required");
  }

  incoming.forEach((image) => {
    if (!isValidHttpUrl(image.url)) {
      throw new Error(`Invalid image URL: ${image.url}`);
    }
  });

  const existing = await getListingImagesService(listingId);

  if (existing.length + incoming.length > MAX_LISTING_IMAGES) {
    throw new Error(
      `A listing can have at most ${MAX_LISTING_IMAGES} images (currently ${existing.length})`
    );
  }

  const hasCover = existing.some((image) => image.isCover);
  const incomingCoverIndex = incoming.findIndex((image) => image.isCover);
  const nextSortOrder =
    existing.length > 0
      ? Math.max(...existing.map((image) => image.sortOrder)) + 1
      : 0;

  await db.transaction(async (tx) => {
    if (incomingCoverIndex >= 0 && hasCover) {
      await tx
        .update(listingImages)
        .set({ isCover: false })
        .where(eq(listingImages.listingId, listingId));
    }

    await tx.insert(listingImages).values(
      incoming.map((image, index) => ({
        listingId,
        url: image.url,
        sortOrder: nextSortOrder + index,
        isCover:
          incomingCoverIndex >= 0
            ? index === incomingCoverIndex
            : !hasCover && index === 0,
      }))
    );
  });

  return getListingImagesService(listingId);
};

/**
 * Removes one image from a listing.
 *
 * If the removed image was the cover, the next image becomes the cover.
 *
 * Returns the removed image so the controller can also delete the
 * file from storage (Cloudinary, S3, ...).
 */
export const removeListingImageService = async (
  listingId: string,
  imageId: string,
  actor: ListingActor
): Promise<TSelectListingImage> => {
  const listing = await findListingOrThrow(listingId);

  assertListingOwnerOrAdmin(listing, actor);
  assertListingEditable(listing, actor);

  const image = await db.query.listingImages.findFirst({
    where: and(
      eq(listingImages.id, imageId),
      eq(listingImages.listingId, listingId)
    ),
  });

  if (!image) {
    throw new Error("Image not found");
  }

  await db.transaction(async (tx) => {
    await tx.delete(listingImages).where(eq(listingImages.id, imageId));

    if (image.isCover) {
      const [nextImage] = await tx
        .select()
        .from(listingImages)
        .where(eq(listingImages.listingId, listingId))
        .orderBy(asc(listingImages.sortOrder))
        .limit(1);

      if (nextImage) {
        await tx
          .update(listingImages)
          .set({ isCover: true })
          .where(eq(listingImages.id, nextImage.id));
      }
    }
  });

  return image;
};

/**
 * Sets a listing's cover image.
 */
export const setListingCoverImageService = async (
  listingId: string,
  imageId: string,
  actor: ListingActor
): Promise<TSelectListingImage[]> => {
  const listing = await findListingOrThrow(listingId);

  assertListingOwnerOrAdmin(listing, actor);
  assertListingEditable(listing, actor);

  const image = await db.query.listingImages.findFirst({
    where: and(
      eq(listingImages.id, imageId),
      eq(listingImages.listingId, listingId)
    ),
    columns: { id: true },
  });

  if (!image) {
    throw new Error("Image not found");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(listingImages)
      .set({ isCover: false })
      .where(eq(listingImages.listingId, listingId));

    await tx
      .update(listingImages)
      .set({ isCover: true })
      .where(eq(listingImages.id, imageId));
  });

  return getListingImagesService(listingId);
};

/**
 * Reorders a listing's images.
 *
 * Every image ID must belong to the listing.
 * Runs in a single transaction.
 */
export const reorderListingImagesService = async (
  listingId: string,
  actor: ListingActor,
  items: ReorderListingImageItem[]
): Promise<TSelectListingImage[]> => {
  const listing = await findListingOrThrow(listingId);

  assertListingOwnerOrAdmin(listing, actor);
  assertListingEditable(listing, actor);

  if (items.length === 0) {
    throw new Error("No images provided for reordering");
  }

  const ids = items.map((item) => item.id);

  if (new Set(ids).size !== ids.length) {
    throw new Error("Duplicate image IDs are not allowed");
  }

  const existing = await db
    .select({ id: listingImages.id })
    .from(listingImages)
    .where(
      and(
        eq(listingImages.listingId, listingId),
        inArray(listingImages.id, ids)
      )
    );

  if (existing.length !== ids.length) {
    throw new Error("One or more images were not found on this listing");
  }

  await db.transaction(async (tx) => {
    for (const item of items) {
      await tx
        .update(listingImages)
        .set({ sortOrder: item.sortOrder })
        .where(eq(listingImages.id, item.id));
    }
  });

  return getListingImagesService(listingId);
};

/* =========================================================
   LISTING — DELETE / RESTORE
   ========================================================= */

/**
 * Soft-deletes a listing.
 *
 * IMPORTANT:
 * Listings are referenced by offers, trades, chats, reviews and
 * reports, so they are never physically removed here. The listing
 * is marked "removed" and deletedAt is set.
 *
 * Rules:
 * - Only the seller or an admin can delete.
 * - FIXED: A listing with a pending, reserved or DISPUTED trade
 *          deal cannot be deleted until the trade is completed
 *          or cancelled (admins can override).
 * - When an admin deletes someone else's listing, a moderation
 *   action is recorded.
 */
export const deleteListingService = async (
  id: string,
  actor: ListingActor,
  reason?: string
): Promise<TSelectListing> => {
  const listing = await findListingOrThrow(id);

  assertListingOwnerOrAdmin(listing, actor);

  const admin = isAdminActor(actor);

  if (!admin) {
    const [activeTrades] = await db
      .select({ total: count() })
      .from(tradeDeals)
      .where(
        and(
          eq(tradeDeals.listingId, id),
          inArray(tradeDeals.status, ["pending", "reserved", "disputed"])
        )
      );

    if (Number(activeTrades?.total ?? 0) > 0) {
      throw new Error(
        "This listing has an active trade. Complete or cancel the trade before deleting it"
      );
    }
  }

  const adminRemovedOthersListing = admin && listing.sellerId !== actor.id;

  return db.transaction(async (tx) => {
    const [deleted] = await tx
      .update(listings)
      .set({
        status: "removed",
        deletedAt: new Date(),
        isBoosted: false,
        boostExpiresAt: null,
        ...(adminRemovedOthersListing && {
          metadata: {
            ...(listing.metadata ?? {}),
            moderation: {
              removedById: actor.id,
              removedAt: new Date().toISOString(),
              reason: reason ?? null,
            },
          },
        }),
      })
      .where(eq(listings.id, id))
      .returning();

    if (!deleted) {
      throw new Error("Failed to delete listing");
    }

    if (adminRemovedOthersListing) {
      await tx.insert(moderationActions).values({
        adminId: actor.id,
        actionType: "remove_listing",
        targetUserId: listing.sellerId,
        targetListingId: listing.id,
        notes: reason ?? null,
        metadata: {
          previousStatus: listing.status,
        },
      });
    }

    return deleted;
  });
};

/**
 * Restores a soft-deleted listing (admin only).
 *
 * The listing returns to "pending" so it is reviewed again.
 */
export const restoreListingService = async (
  id: string,
  admin: ListingActor
): Promise<TSelectListing> => {
  assertAdmin(admin);

  const listing = await findListingOrThrow(id, true);

  if (!listing.deletedAt) {
    throw new Error("This listing has not been deleted");
  }

  const [restored] = await db
    .update(listings)
    .set({
      deletedAt: null,
      status: "pending",
    })
    .where(eq(listings.id, id))
    .returning();

  if (!restored) {
    throw new Error("Failed to restore listing");
  }

  return restored;
};

/**
 * Permanently deletes a soft-deleted listing (admin only).
 *
 * Images, offers, trades and chat links cascade or detach per the
 * schema rules.
 *
 * Returns the image URLs so the controller can also delete the
 * files from storage.
 */
export const permanentlyDeleteListingService = async (
  id: string,
  admin: ListingActor
): Promise<{ listing: TSelectListing; imageUrls: string[] }> => {
  assertAdmin(admin);

  const listing = await findListingOrThrow(id, true);

  if (!listing.deletedAt) {
    throw new Error(
      "Only deleted listings can be permanently removed. Delete the listing first"
    );
  }

  const images = await getListingImagesService(id);

  const [removed] = await db
    .delete(listings)
    .where(eq(listings.id, id))
    .returning();

  if (!removed) {
    throw new Error("Failed to permanently delete listing");
  }

  return {
    listing: removed,
    imageUrls: images.map((image) => image.url),
  };
};

/* =========================================================
   LISTING — CHECK EXISTENCE / OWNERSHIP
   ========================================================= */

/**
 * Checks whether a listing exists (and is not deleted).
 */
export const listingExistsService = async (
  id: string
): Promise<boolean> => {
  const listing = await db.query.listings.findFirst({
    where: and(eq(listings.id, id), isNull(listings.deletedAt)),
    columns: {
      id: true,
    },
  });

  return Boolean(listing);
};

/**
 * Checks whether a user owns a listing.
 */
export const isListingOwnerService = async (
  id: string,
  userId: string
): Promise<boolean> => {
  const listing = await db.query.listings.findFirst({
    where: and(
      eq(listings.id, id),
      eq(listings.sellerId, userId),
      isNull(listings.deletedAt)
    ),
    columns: {
      id: true,
    },
  });

  return Boolean(listing);
};

/* =========================================================
   LISTING — COUNT
   ========================================================= */

/**
 * Counts listings matching the same filters as listListingsService
 * (pagination and sorting are ignored).
 */
export const countListingsService = async (
  filters: ListListingsFilters = {}
): Promise<number> => {
  const categoryIds = await resolveCategoryIds(filters);

  const conditions = buildListingConditions(filters, categoryIds);

  const [result] = await db
    .select({
      total: count(),
    })
    .from(listings)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return Number(result?.total ?? 0);
};

/**
 * Counts a seller's listings, optionally restricted to statuses.
 */
export const countListingsBySellerService = async (
  sellerId: string,
  status?: ListingStatus | ListingStatus[]
): Promise<number> => {
  return countListingsService({
    sellerId,
    status,
  });
};

/**
 * Counts listings waiting for approval.
 */
export const countPendingListingsService = async (): Promise<number> => {
  return countListingsService({
    status: "pending",
  });
};

/* =========================================================
   LISTING — DASHBOARD STATISTICS
   ========================================================= */

/**
 * Retrieves listing statistics for the admin dashboard.
 *
 * Useful for:
 * - Total listings
 * - Listings per status
 * - Currently boosted listings
 * - Average price of active listings
 *
 * Optionally restricted to one campus.
 */
export const getListingStatsService = async (
  campusId?: string
): Promise<ListingStats> => {
  const baseConditions: SQL[] = [isNull(listings.deletedAt)];

  if (campusId) {
    baseConditions.push(eq(listings.campusId, campusId));
  }

  const [statusRows, boostedResult, averageResult] = await Promise.all([
    db
      .select({
        status: listings.status,
        total: count(),
      })
      .from(listings)
      .where(and(...baseConditions))
      .groupBy(listings.status),

    db
      .select({ total: count() })
      .from(listings)
      .where(
        and(
          ...baseConditions,
          eq(listings.status, "active"),
          activeBoostCondition
        )
      ),

    db
      .select({
        average: sql<number>`COALESCE(AVG(${listings.priceKes}), 0)`,
      })
      .from(listings)
      .where(and(...baseConditions, eq(listings.status, "active"))),
  ]);

  const byStatus: Record<string, number> = {};

  listingStatusEnum.enumValues.forEach((status) => {
    byStatus[status] = 0;
  });

  let total = 0;

  statusRows.forEach((row) => {
    const value = Number(row.total ?? 0);
    byStatus[row.status] = value;
    total += value;
  });

  return {
    total,
    byStatus,
    boosted: Number(boostedResult[0]?.total ?? 0),
    averageActivePriceKes: Math.round(Number(averageResult[0]?.average ?? 0)),
  };
};

/**
 * Retrieves a seller's dashboard statistics.
 *
 * Useful for:
 * - Total listings
 * - Listings per status
 * - Total views
 * - Total favorites
 */
export const getSellerListingStatsService = async (
  sellerId: string
): Promise<SellerListingStats> => {
  const rows = await db
    .select({
      status: listings.status,
      total: count(),
      views: sql<number>`COALESCE(SUM(${listings.viewCount}), 0)`,
      favorites: sql<number>`COALESCE(SUM(${listings.favoriteCount}), 0)`,
    })
    .from(listings)
    .where(and(eq(listings.sellerId, sellerId), isNull(listings.deletedAt)))
    .groupBy(listings.status);

  const byStatus: Record<string, number> = {};

  listingStatusEnum.enumValues.forEach((status) => {
    byStatus[status] = 0;
  });

  let total = 0;
  let totalViews = 0;
  let totalFavorites = 0;

  rows.forEach((row) => {
    const value = Number(row.total ?? 0);
    byStatus[row.status] = value;
    total += value;
    totalViews += Number(row.views ?? 0);
    totalFavorites += Number(row.favorites ?? 0);
  });

  return {
    total,
    byStatus,
    totalViews,
    totalFavorites,
  };
};

/**
 * Retrieves the lowest and highest price of active listings.
 *
 * Useful for price filter sliders. Supports campus and
 * category (with children) filters.
 */
export const getListingPriceRangeService = async (
  filters: Pick<ListListingsFilters, "campusId" | "categoryId" | "includeSubcategories"> = {}
): Promise<ListingPriceRange> => {
  const categoryIds = await resolveCategoryIds(filters);

  const conditions = buildListingConditions(
    {
      campusId: filters.campusId,
      status: "active",
    },
    categoryIds
  );

  const [result] = await db
    .select({
      min: sql<number>`COALESCE(MIN(${listings.priceKes}), 0)`,
      max: sql<number>`COALESCE(MAX(${listings.priceKes}), 0)`,
    })
    .from(listings)
    .where(and(...conditions));

  return {
    minPriceKes: Number(result?.min ?? 0),
    maxPriceKes: Number(result?.max ?? 0),
  };
};

/**
 * Counts active listings per category.
 *
 * FIXED: Listings with `categoryId: null` are excluded
 *        so the UI does not render an "Uncategorized (N)" chip.
 *
 * Useful for showing "Phones (24)" next to each category.
 */
export const getListingCountsByCategoryService = async (
  campusId?: string
): Promise<ListingCategoryCount[]> => {
  const conditions: SQL[] = [
    isNull(listings.deletedAt),
    eq(listings.status, "active"),
    isNotNull(listings.categoryId),    // FIXED
  ];

  if (campusId) {
    conditions.push(eq(listings.campusId, campusId));
  }

  const rows = await db
    .select({
      categoryId: listings.categoryId,
      total: count(),
    })
    .from(listings)
    .where(and(...conditions))
    .groupBy(listings.categoryId);

  return rows.map((row) => ({
    categoryId: row.categoryId,
    total: Number(row.total ?? 0),
  }));
};