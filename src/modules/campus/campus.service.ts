
import db from "../../drizzle/db";
import {
  campuses,
  TInsertCampus,
  TSelectCampus,
} from "../../drizzle/schema";

import {
  eq,
  and,
  or,
  ilike,
  asc,
  desc,
  count,
  ne,
  type SQL,
} from "drizzle-orm";

/* =========================================================
   TYPES & INTERFACES
   ========================================================= */

/**
 * Supported campus sorting fields.
 */
export type CampusSortBy =
  | "name"
  | "createdAt"
  | "updatedAt"
  | "county"
  | "town";

/**
 * Campus sorting direction.
 */
export type CampusSortOrder = "asc" | "desc";

/**
 * Campus listing filters.
 *
 * Used by:
 * - Admin campus management
 * - Public campus discovery
 * - Campus selection during signup
 * - Search and filtering interfaces
 */
export interface ListCampusesFilters {
  search?: string;
  county?: string;
  town?: string;
  isActive?: boolean;

  page?: number;
  limit?: number;

  sortBy?: CampusSortBy;
  sortOrder?: CampusSortOrder;
}

/**
 * Pagination metadata.
 */
export interface CampusPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Paginated campus response.
 */
export interface PaginatedCampuses {
  data: TSelectCampus[];
  pagination: CampusPagination;
}

/**
 * Allowed campus update fields.
 *
 * Prevents clients from changing:
 * - id
 * - createdAt
 */
export type UpdateCampusPayload = Partial<
  Pick<
    TInsertCampus,
    | "name"
    | "slug"
    | "county"
    | "town"
    | "address"
    | "logoUrl"
    | "isActive"
  >
>;

/**
 * Campus dashboard statistics.
 */
export interface CampusStats {
  total: number;
  active: number;
  inactive: number;
}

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
 * Builds reusable campus filters.
 */
const buildCampusConditions = (
  filters: Partial<ListCampusesFilters>
): SQL[] => {
  const conditions: SQL[] = [];

  const {
    search,
    county,
    town,
    isActive,
  } = filters;

  if (search?.trim()) {
    const searchTerm = `%${search.trim()}%`;

    const searchCondition = or(
      ilike(campuses.name, searchTerm),
      ilike(campuses.slug, searchTerm),
      ilike(campuses.county, searchTerm),
      ilike(campuses.town, searchTerm)
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (county?.trim()) {
    conditions.push(
      ilike(campuses.county, county.trim())
    );
  }

  if (town?.trim()) {
    conditions.push(
      ilike(campuses.town, town.trim())
    );
  }

  if (isActive !== undefined) {
    conditions.push(
      eq(campuses.isActive, isActive)
    );
  }

  return conditions;
};

/**
 * Returns a safe sorting column.
 */
const getCampusSortColumn = (
  sortBy: CampusSortBy = "name"
) => {
  const columns = {
    name: campuses.name,
    createdAt: campuses.createdAt,
    updatedAt: campuses.updatedAt,
    county: campuses.county,
    town: campuses.town,
  };

  return columns[sortBy] ?? campuses.name;
};

/**
 * Checks whether a campus exists.
 */
const findCampusOrThrow = async (
  id: string
): Promise<TSelectCampus> => {
  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, id),
  });

  if (!campus) {
    throw new Error("Campus not found");
  }

  return campus;
};

/* =========================================================
   CAMPUS — CREATE
   ========================================================= */

/**
 * Creates a new campus.
 *
 * Features:
 * - Checks slug availability.
 * - Creates the campus record.
 * - Returns the created campus.
 *
 * The database unique constraint remains the final
 * protection against simultaneous duplicate inserts.
 */
export const createCampusService = async (
  campus: TInsertCampus
): Promise<TSelectCampus> => {
  const existingSlug = await campusSlugExistsService(
    campus.slug
  );

  if (existingSlug) {
    throw new Error(
      "A campus with this slug already exists"
    );
  }

  const [newCampus] = await db
    .insert(campuses)
    .values(campus)
    .returning();

  if (!newCampus) {
    throw new Error("Failed to create campus");
  }

  return newCampus;
};

/* =========================================================
   CAMPUS — READ BY ID
   ========================================================= */

/**
 * Retrieves a campus using its UUID.
 *
 * Includes inactive campuses.
 * Useful for admin management.
 */
export const getCampusByIdService = async (
  id: string
): Promise<TSelectCampus | undefined> => {
  return db.query.campuses.findFirst({
    where: eq(campuses.id, id),
  });
};

/**
 * Retrieves an active campus by UUID.
 *
 * Useful for public-facing features.
 */
export const getActiveCampusByIdService = async (
  id: string
): Promise<TSelectCampus | undefined> => {
  return db.query.campuses.findFirst({
    where: and(
      eq(campuses.id, id),
      eq(campuses.isActive, true)
    ),
  });
};

/* =========================================================
   CAMPUS — READ BY SLUG
   ========================================================= */

/**
 * Retrieves a campus using its unique slug.
 */
export const getCampusBySlugService = async (
  slug: string
): Promise<TSelectCampus | undefined> => {
  return db.query.campuses.findFirst({
    where: eq(campuses.slug, slug),
  });
};

/**
 * Retrieves an active campus using its slug.
 */
export const getActiveCampusBySlugService = async (
  slug: string
): Promise<TSelectCampus | undefined> => {
  return db.query.campuses.findFirst({
    where: and(
      eq(campuses.slug, slug),
      eq(campuses.isActive, true)
    ),
  });
};

/* =========================================================
   CAMPUS — READ BY NAME
   ========================================================= */

/**
 * Case-insensitive exact campus name lookup.
 */
export const getCampusByNameService = async (
  name: string
): Promise<TSelectCampus | undefined> => {
  return db.query.campuses.findFirst({
    where: ilike(campuses.name, name.trim()),
  });
};

/* =========================================================
   CAMPUS — LIST ALL / SEARCH / FILTER / PAGINATION
   ========================================================= */

/**
 * Retrieves campuses with:
 *
 * - Search by name
 * - Search by slug
 * - Search by county
 * - Search by town
 * - County filtering
 * - Town filtering
 * - Active/inactive filtering
 * - Pagination
 * - Sorting
 *
 * Admins can retrieve all campuses.
 * Public endpoints should explicitly request isActive: true.
 */
export const listCampusesService = async (
  filters: ListCampusesFilters = {}
): Promise<PaginatedCampuses> => {
  const {
    page,
    limit,
    offset,
  } = normalizePagination(
    filters.page,
    filters.limit
  );

  const conditions = buildCampusConditions(filters);

  const whereCondition =
    conditions.length > 0
      ? and(...conditions)
      : undefined;

  const sortColumn = getCampusSortColumn(
    filters.sortBy
  );

  const orderBy =
    filters.sortOrder === "desc"
      ? desc(sortColumn)
      : asc(sortColumn);

  const [data, totalResult] = await Promise.all([
    db
      .select()
      .from(campuses)
      .where(whereCondition)
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset),

    db
      .select({
        total: count(),
      })
      .from(campuses)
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
   CAMPUS — LIST ACTIVE CAMPUSES
   ========================================================= */

/**
 * Retrieves only active campuses.
 *
 * Useful for:
 * - Signup screens
 * - Campus selection dropdowns
 * - Public campus directories
 * - Campus discovery
 */
export const getActiveCampusesService = async (
  filters: Omit<ListCampusesFilters, "isActive"> = {}
): Promise<PaginatedCampuses> => {
  return listCampusesService({
    ...filters,
    isActive: true,
  });
};

/* =========================================================
   CAMPUS — LIST INACTIVE CAMPUSES
   ========================================================= */

/**
 * Retrieves inactive campuses.
 *
 * Useful for administrator dashboards.
 */
export const getInactiveCampusesService = async (
  filters: Omit<ListCampusesFilters, "isActive"> = {}
): Promise<PaginatedCampuses> => {
  return listCampusesService({
    ...filters,
    isActive: false,
  });
};

/* =========================================================
   CAMPUS — SEARCH
   ========================================================= */

/**
 * Searches campuses by name, slug, county or town.
 *
 * Returns paginated results.
 */
export const searchCampusesService = async (
  search: string,
  page = 1,
  limit = 20
): Promise<PaginatedCampuses> => {
  if (!search.trim()) {
    throw new Error("Search term is required");
  }

  return listCampusesService({
    search,
    page,
    limit,
  });
};

/* =========================================================
   CAMPUS — FILTER BY COUNTY
   ========================================================= */

/**
 * Retrieves active campuses in a particular county.
 */
export const getCampusesByCountyService = async (
  county: string
): Promise<TSelectCampus[]> => {
  if (!county.trim()) {
    throw new Error("County is required");
  }

  return db
    .select()
    .from(campuses)
    .where(
      and(
        ilike(campuses.county, county.trim()),
        eq(campuses.isActive, true)
      )
    )
    .orderBy(asc(campuses.name));
};

/* =========================================================
   CAMPUS — FILTER BY TOWN
   ========================================================= */

/**
 * Retrieves active campuses in a particular town.
 */
export const getCampusesByTownService = async (
  town: string
): Promise<TSelectCampus[]> => {
  if (!town.trim()) {
    throw new Error("Town is required");
  }

  return db
    .select()
    .from(campuses)
    .where(
      and(
        ilike(campuses.town, town.trim()),
        eq(campuses.isActive, true)
      )
    )
    .orderBy(asc(campuses.name));
};

/* =========================================================
   CAMPUS — UPDATE
   ========================================================= */

/**
 * Updates campus information.
 *
 * Supports:
 * - Name
 * - Slug
 * - County
 * - Town
 * - Address
 * - Logo
 * - Active status
 *
 * Prevents:
 * - Updating a nonexistent campus.
 * - Reusing another campus's slug.
 * - Updating protected database fields.
 */
export const updateCampusService = async (
  id: string,
  updates: UpdateCampusPayload
): Promise<TSelectCampus> => {
  await findCampusOrThrow(id);

  if (Object.keys(updates).length === 0) {
    throw new Error(
      "No campus information provided for update"
    );
  }

  if (updates.slug !== undefined) {
    const existingSlug = await campusSlugExistsService(
      updates.slug,
      id
    );

    if (existingSlug) {
      throw new Error(
        "Another campus is already using this slug"
      );
    }
  }

  const [updatedCampus] = await db
    .update(campuses)
    .set(updates)
    .where(eq(campuses.id, id))
    .returning();

  if (!updatedCampus) {
    throw new Error("Failed to update campus");
  }

  return updatedCampus;
};

/* =========================================================
   CAMPUS — ACTIVATE
   ========================================================= */

/**
 * Activates a campus.
 *
 * Makes it available for public campus selection.
 */
export const activateCampusService = async (
  id: string
): Promise<TSelectCampus> => {
  const [activatedCampus] = await db
    .update(campuses)
    .set({
      isActive: true,
    })
    .where(eq(campuses.id, id))
    .returning();

  if (!activatedCampus) {
    throw new Error("Campus not found or activation failed");
  }

  return activatedCampus;
};

/* =========================================================
   CAMPUS — DEACTIVATE
   ========================================================= */

/**
 * Deactivates a campus.
 *
 * Existing campus relationships are preserved.
 * The campus is excluded from active campus discovery.
 */
export const deactivateCampusService = async (
  id: string
): Promise<TSelectCampus> => {
  const [deactivatedCampus] = await db
    .update(campuses)
    .set({
      isActive: false,
    })
    .where(eq(campuses.id, id))
    .returning();

  if (!deactivatedCampus) {
    throw new Error("Campus not found or deactivation failed");
  }

  return deactivatedCampus;
};

/* =========================================================
   CAMPUS — SOFT DELETE
   ========================================================= */

/**
 * Soft-deletes a campus.
 *
 * IMPORTANT:
 * We do not physically delete campus records because
 * they are referenced by many KampoMarket features.
 *
 * This operation simply marks the campus inactive.
 */
export const deleteCampusService = async (
  id: string
): Promise<TSelectCampus> => {
  return deactivateCampusService(id);
};

/* =========================================================
   CAMPUS — CHECK EXISTENCE
   ========================================================= */

/**
 * Checks whether a campus exists.
 */
export const campusExistsService = async (
  id: string
): Promise<boolean> => {
  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, id),
    columns: {
      id: true,
    },
  });

  return Boolean(campus);
};

/**
 * Checks whether a campus slug is already registered.
 *
 * excludeId allows an existing campus to retain its
 * current slug when updating other campus information.
 */
export const campusSlugExistsService = async (
  slug: string,
  excludeId?: string
): Promise<boolean> => {
  const conditions: SQL[] = [
    eq(campuses.slug, slug),
  ];

  if (excludeId) {
    conditions.push(ne(campuses.id, excludeId));
  }

  const campus = await db.query.campuses.findFirst({
    where: and(...conditions),
    columns: {
      id: true,
    },
  });

  return Boolean(campus);
};

/* =========================================================
   CAMPUS — COUNT
   ========================================================= */

/**
 * Counts all campuses.
 */
export const countCampusesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(campuses);

  return Number(result?.total ?? 0);
};

/**
 * Counts active campuses.
 */
export const countActiveCampusesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(campuses)
    .where(eq(campuses.isActive, true));

  return Number(result?.total ?? 0);
};

/**
 * Counts inactive campuses.
 */
export const countInactiveCampusesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(campuses)
    .where(eq(campuses.isActive, false));

  return Number(result?.total ?? 0);
};

/* =========================================================
   CAMPUS — DASHBOARD STATISTICS
   ========================================================= */

/**
 * Retrieves campus statistics for the admin dashboard.
 *
 * Useful for:
 * - Total campuses
 * - Active campuses
 * - Inactive campuses
 */
export const getCampusStatsService = async (): Promise<CampusStats> => {
  const [
    total,
    active,
    inactive,
  ] = await Promise.all([
    countCampusesService(),
    countActiveCampusesService(),
    countInactiveCampusesService(),
  ]);

  return {
    total,
    active,
    inactive,
  };
};

/* =========================================================
   CAMPUS — DISTINCT COUNTIES
   ========================================================= */

/**
 * Retrieves unique counties that have active campuses.
 *
 * Useful for location filter dropdowns.
 */
export const getCampusCountiesService = async (): Promise<string[]> => {
  const result = await db
    .selectDistinct({
      county: campuses.county,
    })
    .from(campuses)
    .where(eq(campuses.isActive, true))
    .orderBy(asc(campuses.county));

  return result
    .map((item) => item.county)
    .filter((county): county is string => Boolean(county));
};

/* =========================================================
   CAMPUS — DISTINCT TOWNS
   ========================================================= */

/**
 * Retrieves unique towns that have active campuses.
 *
 * If county is provided, results are restricted to that county.
 */
export const getCampusTownsService = async (
  county?: string
): Promise<string[]> => {
  const conditions: SQL[] = [
    eq(campuses.isActive, true),
  ];

  if (county?.trim()) {
    conditions.push(
      ilike(campuses.county, county.trim())
    );
  }

  const result = await db
    .selectDistinct({
      town: campuses.town,
    })
    .from(campuses)
    .where(and(...conditions))
    .orderBy(asc(campuses.town));

  return result
    .map((item) => item.town)
    .filter((town): town is string => Boolean(town));
};
