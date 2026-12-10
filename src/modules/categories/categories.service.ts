import db from "../../drizzle/db";
import {
  categories,
  listings,
  serviceProviders,
  services,
  businesses,
  businessProducts,
  TInsertCategory,
  TSelectCategory,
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
  isNull,
  inArray,
  type SQL,
} from "drizzle-orm";

/* =========================================================
   TYPES & INTERFACES
   ========================================================= */

/**
 * Category type, derived from the category_type pgEnum
 * (marketplace, service, hostel, lost_found, project,
 * opportunity, deal, event, business).
 */
export type CategoryType = TSelectCategory["type"];

/**
 * Supported category sorting fields.
 */
export type CategorySortBy =
  | "name"
  | "sortOrder"
  | "createdAt"
  | "type";

/**
 * Category sorting direction.
 */
export type CategorySortOrder = "asc" | "desc";

/**
 * Category listing filters.
 *
 * Used by:
 * - Admin category management
 * - Marketplace / services / hostels category pickers
 * - Search and filtering interfaces
 *
 * parentId:
 * - undefined  -> any category
 * - null       -> root categories only
 * - string     -> direct children of that parent
 */
export interface ListCategoriesFilters {
  search?: string;
  type?: CategoryType;
  parentId?: string | null;
  isActive?: boolean;

  page?: number;
  limit?: number;

  sortBy?: CategorySortBy;
  sortOrder?: CategorySortOrder;
}

/**
 * Pagination metadata.
 */
export interface CategoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Paginated category response.
 */
export interface PaginatedCategories {
  data: TSelectCategory[];
  pagination: CategoryPagination;
}

/**
 * Category with its `parent` and `children` relations
 * (from categoriesRelations).
 */
export type CategoryWithRelations = TSelectCategory & {
  parent: TSelectCategory | null;
  children: TSelectCategory[];
};

/**
 * Recursive category tree node.
 */
export type CategoryNode = TSelectCategory & {
  children: CategoryNode[];
};

/**
 * Allowed category update fields.
 *
 * Prevents clients from changing:
 * - id
 * - createdAt
 */
export type UpdateCategoryPayload = Partial<
  Pick<
    TInsertCategory,
    | "name"
    | "slug"
    | "type"
    | "parentId"
    | "iconUrl"
    | "sortOrder"
    | "isActive"
  >
>;

/**
 * Bulk reorder item.
 */
export interface ReorderCategoryItem {
  id: string;
  sortOrder: number;
}

/**
 * Everything that points at a category.
 */
export interface CategoryUsage {
  listings: number;
  serviceProviders: number;
  services: number;
  businesses: number;
  businessProducts: number;
  children: number;
  total: number;
}

/**
 * Category dashboard statistics.
 */
export interface CategoryStats {
  total: number;
  active: number;
  inactive: number;
  roots: number;
  byType: Record<string, number>;
}

/* =========================================================
   CONSTANTS
   ========================================================= */

/**
 * Maximum nesting depth.
 * 1 = root, 2 = child, 3 = grandchild.
 */
const MAX_CATEGORY_DEPTH = 3;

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
 * Converts any text into a URL-safe slug.
 */
const slugify = (input: string): string => {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
};

/**
 * Builds reusable category filters.
 */
const buildCategoryConditions = (
  filters: Partial<ListCategoriesFilters>
): SQL[] => {
  const conditions: SQL[] = [];

  const {
    search,
    type,
    parentId,
    isActive,
  } = filters;

  if (search?.trim()) {
    const searchTerm = `%${search.trim()}%`;

    const searchCondition = or(
      ilike(categories.name, searchTerm),
      ilike(categories.slug, searchTerm)
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (type) {
    conditions.push(eq(categories.type, type));
  }

  if (parentId === null) {
    conditions.push(isNull(categories.parentId));
  } else if (typeof parentId === "string") {
    conditions.push(eq(categories.parentId, parentId));
  }

  if (isActive !== undefined) {
    conditions.push(
      eq(categories.isActive, isActive)
    );
  }

  return conditions;
};

/**
 * Returns a safe sorting column.
 */
const getCategorySortColumn = (
  sortBy: CategorySortBy = "sortOrder"
) => {
  const columns = {
    name: categories.name,
    sortOrder: categories.sortOrder,
    createdAt: categories.createdAt,
    type: categories.type,
  };

  return columns[sortBy] ?? categories.sortOrder;
};

/**
 * Checks whether a category exists.
 */
const findCategoryOrThrow = async (
  id: string
): Promise<TSelectCategory> => {
  const category = await db.query.categories.findFirst({
    where: eq(categories.id, id),
  });

  if (!category) {
    throw new Error("Category not found");
  }

  return category;
};

/**
 * Walks up the parent chain.
 *
 * Returns: [parent, grandparent, ..., root]
 *
 * Protected against circular data with a visited set.
 */
const findCategoryAncestors = async (
  id: string
): Promise<TSelectCategory[]> => {
  const chain: TSelectCategory[] = [];
  const visited = new Set<string>([id]);

  let current = await db.query.categories.findFirst({
    where: eq(categories.id, id),
  });

  while (current?.parentId && !visited.has(current.parentId)) {
    visited.add(current.parentId);

    const parent = await db.query.categories.findFirst({
      where: eq(categories.id, current.parentId),
    });

    if (!parent) break;

    chain.push(parent);
    current = parent;
  }

  return chain;
};

/**
 * Returns the number of levels in the subtree under a category.
 *
 * 1 = category has no children
 * 2 = category has children but no grandchildren
 */
const getCategorySubtreeDepth = async (
  id: string
): Promise<number> => {
  let depth = 1;
  let frontier = [id];
  const visited = new Set<string>([id]);

  while (frontier.length > 0) {
    const rows = await db
      .select({ id: categories.id })
      .from(categories)
      .where(inArray(categories.parentId, frontier));

    frontier = rows
      .map((row) => row.id)
      .filter((childId) => !visited.has(childId));

    frontier.forEach((childId) => visited.add(childId));

    if (frontier.length > 0) depth += 1;
  }

  return depth;
};

/**
 * Validates a parent category.
 *
 * Rules:
 * - Parent must exist.
 * - Parent must have the same type as the category.
 * - A category cannot be its own parent.
 * - A category cannot be moved under its own descendant.
 * - Nesting cannot exceed MAX_CATEGORY_DEPTH
 *   (including the category's existing children).
 */
const assertValidParent = async (
  parentId: string,
  type: CategoryType,
  selfId?: string
): Promise<void> => {
  if (selfId && parentId === selfId) {
    throw new Error("A category cannot be its own parent");
  }

  const parent = await db.query.categories.findFirst({
    where: eq(categories.id, parentId),
  });

  if (!parent) {
    throw new Error("Parent category not found");
  }

  if (parent.type !== type) {
    throw new Error(
      `Parent category type (${parent.type}) must match category type (${type})`
    );
  }

  const ancestors = await findCategoryAncestors(parentId);

  if (selfId && ancestors.some((ancestor) => ancestor.id === selfId)) {
    throw new Error(
      "A category cannot be moved under one of its own descendants"
    );
  }

  const parentDepth = ancestors.length + 1;
  const subtreeDepth = selfId
    ? await getCategorySubtreeDepth(selfId)
    : 1;

  const deepestLevel = parentDepth + subtreeDepth;

  if (deepestLevel > MAX_CATEGORY_DEPTH) {
    throw new Error(
      `Categories can only be nested ${MAX_CATEGORY_DEPTH} levels deep`
    );
  }
};

/**
 * Builds a nested tree from a flat category list.
 */
const buildCategoryTree = (
  rows: TSelectCategory[]
): CategoryNode[] => {
  const map = new Map<string, CategoryNode>();

  rows.forEach((row) => {
    map.set(row.id, { ...row, children: [] });
  });

  const roots: CategoryNode[] = [];

  for (const node of map.values()) {
    const parent = node.parentId
      ? map.get(node.parentId)
      : undefined;

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
};

/* =========================================================
   CATEGORY — SLUG GENERATION
   ========================================================= */

/**
 * Generates a unique slug from a category name.
 *
 * Example:
 * "Books & Stationery" -> "books-and-stationery"
 * If taken               -> "books-and-stationery-2"
 *
 * Useful when the client only sends a name:
 *   slug: await generateCategorySlugService(name)
 */
export const generateCategorySlugService = async (
  name: string,
  excludeId?: string
): Promise<string> => {
  const base = slugify(name) || "category";

  let candidate = base;
  let suffix = 2;

  while (await categorySlugExistsService(candidate, excludeId)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }

  return candidate;
};

/* =========================================================
   CATEGORY — CREATE
   ========================================================= */

/**
 * Creates a new category.
 *
 * Features:
 * - Checks slug availability.
 * - Validates the parent category (exists, same type,
 *   depth limit).
 * - Creates the category record.
 * - Returns the created category.
 *
 * The database unique constraint remains the final
 * protection against simultaneous duplicate inserts.
 */
export const createCategoryService = async (
  category: TInsertCategory
): Promise<TSelectCategory> => {
  if (!category.name?.trim()) {
    throw new Error("Category name is required");
  }

  const existingSlug = await categorySlugExistsService(
    category.slug
  );

  if (existingSlug) {
    throw new Error(
      "A category with this slug already exists"
    );
  }

  if (category.parentId) {
    await assertValidParent(
      category.parentId,
      category.type
    );
  }

  const [newCategory] = await db
    .insert(categories)
    .values({
      ...category,
      name: category.name.trim(),
    })
    .returning();

  if (!newCategory) {
    throw new Error("Failed to create category");
  }

  return newCategory;
};

/* =========================================================
   CATEGORY — READ BY ID
   ========================================================= */

/**
 * Retrieves a category using its UUID.
 *
 * Includes inactive categories.
 * Useful for admin management.
 */
export const getCategoryByIdService = async (
  id: string
): Promise<TSelectCategory | undefined> => {
  return db.query.categories.findFirst({
    where: eq(categories.id, id),
  });
};

/**
 * Retrieves an active category by UUID.
 *
 * Useful for public-facing features.
 */
export const getActiveCategoryByIdService = async (
  id: string
): Promise<TSelectCategory | undefined> => {
  return db.query.categories.findFirst({
    where: and(
      eq(categories.id, id),
      eq(categories.isActive, true)
    ),
  });
};

/**
 * Retrieves a category by UUID together with its
 * `parent` and `children` relations.
 *
 * Set activeOnly to hide inactive children
 * (public screens).
 */
export const getCategoryWithRelationsByIdService = async (
  id: string,
  activeOnly = false
): Promise<CategoryWithRelations | undefined> => {
  return db.query.categories.findFirst({
    where: activeOnly
      ? and(eq(categories.id, id), eq(categories.isActive, true))
      : eq(categories.id, id),
    with: {
      parent: true,
      children: {
        where: activeOnly
          ? eq(categories.isActive, true)
          : undefined,
        orderBy: [
          asc(categories.sortOrder),
          asc(categories.name),
        ],
      },
    },
  });
};

/* =========================================================
   CATEGORY — READ BY SLUG
   ========================================================= */

/**
 * Retrieves a category using its unique slug.
 */
export const getCategoryBySlugService = async (
  slug: string
): Promise<TSelectCategory | undefined> => {
  return db.query.categories.findFirst({
    where: eq(categories.slug, slug),
  });
};

/**
 * Retrieves an active category using its slug.
 */
export const getActiveCategoryBySlugService = async (
  slug: string
): Promise<TSelectCategory | undefined> => {
  return db.query.categories.findFirst({
    where: and(
      eq(categories.slug, slug),
      eq(categories.isActive, true)
    ),
  });
};

/**
 * Retrieves a category by slug together with its
 * `parent` and `children` relations.
 */
export const getCategoryWithRelationsBySlugService = async (
  slug: string,
  activeOnly = false
): Promise<CategoryWithRelations | undefined> => {
  return db.query.categories.findFirst({
    where: activeOnly
      ? and(eq(categories.slug, slug), eq(categories.isActive, true))
      : eq(categories.slug, slug),
    with: {
      parent: true,
      children: {
        where: activeOnly
          ? eq(categories.isActive, true)
          : undefined,
        orderBy: [
          asc(categories.sortOrder),
          asc(categories.name),
        ],
      },
    },
  });
};

/* =========================================================
   CATEGORY — READ BY NAME
   ========================================================= */

/**
 * Case-insensitive exact category name lookup.
 *
 * Names are only unique within a type + parent in practice
 * (e.g. "Men" under Fashion), so pass type (and parentId)
 * to avoid ambiguous matches.
 */
export const getCategoryByNameService = async (
  name: string,
  type?: CategoryType,
  parentId?: string | null
): Promise<TSelectCategory | undefined> => {
  const conditions: SQL[] = [
    ilike(categories.name, name.trim()),
  ];

  if (type) {
    conditions.push(eq(categories.type, type));
  }

  if (parentId === null) {
    conditions.push(isNull(categories.parentId));
  } else if (typeof parentId === "string") {
    conditions.push(eq(categories.parentId, parentId));
  }

  return db.query.categories.findFirst({
    where: and(...conditions),
  });
};

/* =========================================================
   CATEGORY — LIST ALL / SEARCH / FILTER / PAGINATION
   ========================================================= */

/**
 * Retrieves categories with:
 *
 * - Search by name
 * - Search by slug
 * - Type filtering
 * - Parent filtering (root or children of a parent)
 * - Active/inactive filtering
 * - Pagination
 * - Sorting
 *
 * Admins can retrieve all categories.
 * Public endpoints should explicitly request isActive: true.
 */
export const listCategoriesService = async (
  filters: ListCategoriesFilters = {}
): Promise<PaginatedCategories> => {
  const {
    page,
    limit,
    offset,
  } = normalizePagination(
    filters.page,
    filters.limit
  );

  const conditions = buildCategoryConditions(filters);

  const whereCondition =
    conditions.length > 0
      ? and(...conditions)
      : undefined;

  const sortColumn = getCategorySortColumn(
    filters.sortBy
  );

  const primaryOrder =
    filters.sortOrder === "desc"
      ? desc(sortColumn)
      : asc(sortColumn);

  const [data, totalResult] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(whereCondition)
      .orderBy(primaryOrder, asc(categories.name))
      .limit(limit)
      .offset(offset),

    db
      .select({
        total: count(),
      })
      .from(categories)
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
   CATEGORY — LIST ACTIVE CATEGORIES
   ========================================================= */

/**
 * Retrieves only active categories.
 *
 * Useful for:
 * - Listing creation forms
 * - Category pickers
 * - Public category directories
 */
export const getActiveCategoriesService = async (
  filters: Omit<ListCategoriesFilters, "isActive"> = {}
): Promise<PaginatedCategories> => {
  return listCategoriesService({
    ...filters,
    isActive: true,
  });
};

/* =========================================================
   CATEGORY — LIST INACTIVE CATEGORIES
   ========================================================= */

/**
 * Retrieves inactive categories.
 *
 * Useful for administrator dashboards.
 */
export const getInactiveCategoriesService = async (
  filters: Omit<ListCategoriesFilters, "isActive"> = {}
): Promise<PaginatedCategories> => {
  return listCategoriesService({
    ...filters,
    isActive: false,
  });
};

/* =========================================================
   CATEGORY — SEARCH
   ========================================================= */

/**
 * Searches categories by name or slug.
 *
 * Returns paginated results.
 */
export const searchCategoriesService = async (
  search: string,
  type?: CategoryType,
  page = 1,
  limit = 20
): Promise<PaginatedCategories> => {
  if (!search.trim()) {
    throw new Error("Search term is required");
  }

  return listCategoriesService({
    search,
    type,
    page,
    limit,
  });
};

/* =========================================================
   CATEGORY — FILTER BY TYPE
   ========================================================= */

/**
 * Retrieves all active categories of a particular type
 * (not paginated, ordered by sortOrder).
 *
 * Example: all "marketplace" categories for the
 * "Post an item" screen.
 */
export const getCategoriesByTypeService = async (
  type: CategoryType
): Promise<TSelectCategory[]> => {
  return db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.type, type),
        eq(categories.isActive, true)
      )
    )
    .orderBy(asc(categories.sortOrder), asc(categories.name));
};

/* =========================================================
   CATEGORY — ROOT & CHILD CATEGORIES
   ========================================================= */

/**
 * Retrieves active top-level categories.
 *
 * Optionally restricted to a type.
 */
export const getRootCategoriesService = async (
  type?: CategoryType
): Promise<TSelectCategory[]> => {
  const conditions: SQL[] = [
    isNull(categories.parentId),
    eq(categories.isActive, true),
  ];

  if (type) {
    conditions.push(eq(categories.type, type));
  }

  return db
    .select()
    .from(categories)
    .where(and(...conditions))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
};

/**
 * Retrieves the active direct children of a category.
 */
export const getChildCategoriesService = async (
  parentId: string
): Promise<TSelectCategory[]> => {
  await findCategoryOrThrow(parentId);

  return db
    .select()
    .from(categories)
    .where(
      and(
        eq(categories.parentId, parentId),
        eq(categories.isActive, true)
      )
    )
    .orderBy(asc(categories.sortOrder), asc(categories.name));
};

/* =========================================================
   CATEGORY — TREE
   ========================================================= */

/**
 * Retrieves categories as a nested tree.
 *
 * Useful for:
 * - Category menus
 * - Filter sidebars
 * - Admin category management
 *
 * Public screens should leave includeInactive as false.
 */
export const getCategoryTreeService = async (
  type?: CategoryType,
  includeInactive = false
): Promise<CategoryNode[]> => {
  const conditions: SQL[] = [];

  if (type) {
    conditions.push(eq(categories.type, type));
  }

  if (!includeInactive) {
    conditions.push(eq(categories.isActive, true));
  }

  const rows = await db
    .select()
    .from(categories)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(categories.sortOrder), asc(categories.name));

  return buildCategoryTree(rows);
};

/* =========================================================
   CATEGORY — BREADCRUMB
   ========================================================= */

/**
 * Retrieves the path from the root category down to the
 * given category.
 *
 * Example: [Electronics, Phones]
 */
export const getCategoryBreadcrumbService = async (
  id: string
): Promise<TSelectCategory[]> => {
  const category = await findCategoryOrThrow(id);
  const ancestors = await findCategoryAncestors(id);

  return [...ancestors.reverse(), category];
};

/* =========================================================
   CATEGORY — DESCENDANTS
   ========================================================= */

/**
 * Retrieves the ids of every descendant category
 * (children, grandchildren, ...).
 */
export const getCategoryDescendantIdsService = async (
  id: string
): Promise<string[]> => {
  await findCategoryOrThrow(id);

  const result: string[] = [];
  const visited = new Set<string>([id]);
  let frontier = [id];

  while (frontier.length > 0) {
    const rows = await db
      .select({ id: categories.id })
      .from(categories)
      .where(inArray(categories.parentId, frontier));

    frontier = rows
      .map((row) => row.id)
      .filter((childId) => !visited.has(childId));

    frontier.forEach((childId) => visited.add(childId));
    result.push(...frontier);
  }

  return result;
};

/**
 * Retrieves a category id plus all of its descendant ids.
 *
 * Use this when filtering listings / services / businesses
 * by a parent category so child categories are included:
 *
 *   const ids = await getCategoryAndDescendantIdsService(id);
 *   where: inArray(listings.categoryId, ids)
 */
export const getCategoryAndDescendantIdsService = async (
  id: string
): Promise<string[]> => {
  const descendants = await getCategoryDescendantIdsService(id);

  return [id, ...descendants];
};

/* =========================================================
   CATEGORY — UPDATE
   ========================================================= */

/**
 * Updates category information.
 *
 * Supports:
 * - Name
 * - Slug
 * - Type
 * - Parent
 * - Icon
 * - Sort order
 * - Active status
 *
 * Prevents:
 * - Updating a nonexistent category.
 * - Reusing another category's slug.
 * - Changing the type of a category that is in use.
 * - Invalid parents (wrong type, cycles, too deep).
 * - Updating protected database fields.
 */
export const updateCategoryService = async (
  id: string,
  updates: UpdateCategoryPayload
): Promise<TSelectCategory> => {
  const existing = await findCategoryOrThrow(id);

  if (Object.keys(updates).length === 0) {
    throw new Error(
      "No category information provided for update"
    );
  }

  if (updates.name !== undefined && !updates.name.trim()) {
    throw new Error("Category name cannot be empty");
  }

  if (updates.slug !== undefined) {
    const existingSlug = await categorySlugExistsService(
      updates.slug,
      id
    );

    if (existingSlug) {
      throw new Error(
        "Another category is already using this slug"
      );
    }
  }

  const nextType = updates.type ?? existing.type;
  const typeChanged =
    updates.type !== undefined && updates.type !== existing.type;

  if (typeChanged) {
    const usage = await getCategoryUsageService(id);

    if (usage.total > 0) {
      throw new Error(
        "Cannot change the type of a category that has children or is in use"
      );
    }
  }

  if (
    updates.parentId !== undefined &&
    updates.parentId !== existing.parentId
  ) {
    if (updates.parentId) {
      await assertValidParent(updates.parentId, nextType, id);
    }
  } else if (typeChanged && existing.parentId) {
    await assertValidParent(existing.parentId, nextType, id);
  }

  const [updatedCategory] = await db
    .update(categories)
    .set({
      ...updates,
      ...(updates.name !== undefined
        ? { name: updates.name.trim() }
        : {}),
    })
    .where(eq(categories.id, id))
    .returning();

  if (!updatedCategory) {
    throw new Error("Failed to update category");
  }

  return updatedCategory;
};

/* =========================================================
   CATEGORY — MOVE
   ========================================================= */

/**
 * Moves a category under a new parent.
 *
 * Pass null to make it a root category.
 */
export const moveCategoryService = async (
  id: string,
  newParentId: string | null
): Promise<TSelectCategory> => {
  return updateCategoryService(id, {
    parentId: newParentId,
  });
};

/* =========================================================
   CATEGORY — REORDER
   ========================================================= */

/**
 * Updates the sortOrder of many categories at once.
 *
 * Runs in a single transaction so the order is never
 * left half-updated.
 */
export const reorderCategoriesService = async (
  items: ReorderCategoryItem[]
): Promise<void> => {
  if (items.length === 0) {
    throw new Error("No categories provided for reordering");
  }

  const ids = items.map((item) => item.id);

  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .where(inArray(categories.id, ids));

  if (existing.length !== new Set(ids).size) {
    throw new Error("One or more categories were not found");
  }

  await db.transaction(async (tx) => {
    for (const item of items) {
      await tx
        .update(categories)
        .set({ sortOrder: item.sortOrder })
        .where(eq(categories.id, item.id));
    }
  });
};

/* =========================================================
   CATEGORY — ACTIVATE
   ========================================================= */

/**
 * Activates a category.
 *
 * Makes it available for public category selection.
 */
export const activateCategoryService = async (
  id: string
): Promise<TSelectCategory> => {
  const [activatedCategory] = await db
    .update(categories)
    .set({
      isActive: true,
    })
    .where(eq(categories.id, id))
    .returning();

  if (!activatedCategory) {
    throw new Error("Category not found or activation failed");
  }

  return activatedCategory;
};

/* =========================================================
   CATEGORY — DEACTIVATE
   ========================================================= */

/**
 * Deactivates a category.
 *
 * Existing listings / services / businesses keep their
 * category. The category is simply excluded from public
 * category discovery.
 *
 * cascade = true also deactivates all descendants.
 */
export const deactivateCategoryService = async (
  id: string,
  cascade = false
): Promise<TSelectCategory> => {
  const [deactivatedCategory] = await db
    .update(categories)
    .set({
      isActive: false,
    })
    .where(eq(categories.id, id))
    .returning();

  if (!deactivatedCategory) {
    throw new Error("Category not found or deactivation failed");
  }

  if (cascade) {
    const descendantIds = await getCategoryDescendantIdsService(id);

    if (descendantIds.length > 0) {
      await db
        .update(categories)
        .set({ isActive: false })
        .where(inArray(categories.id, descendantIds));
    }
  }

  return deactivatedCategory;
};

/* =========================================================
   CATEGORY — DELETE
   ========================================================= */

/**
 * Permanently deletes a category.
 *
 * IMPORTANT:
 * The categories table has no deletedAt column, and many
 * KampoMarket records reference categories. Deletion is
 * therefore blocked while anything still uses the category
 * (children, listings, services, businesses, products).
 *
 * In that case, use deactivateCategoryService instead.
 */
export const deleteCategoryService = async (
  id: string
): Promise<TSelectCategory> => {
  const category = await findCategoryOrThrow(id);

  const usage = await getCategoryUsageService(id);

  if (usage.total > 0) {
    throw new Error(
      "Category is in use and cannot be deleted. Deactivate it instead, or reassign its items and children first"
    );
  }

  const [deletedCategory] = await db
    .delete(categories)
    .where(eq(categories.id, id))
    .returning();

  if (!deletedCategory) {
    throw new Error("Failed to delete category");
  }

  return category;
};

/* =========================================================
   CATEGORY — CHECK EXISTENCE
   ========================================================= */

/**
 * Checks whether a category exists.
 */
export const categoryExistsService = async (
  id: string
): Promise<boolean> => {
  const category = await db.query.categories.findFirst({
    where: eq(categories.id, id),
    columns: {
      id: true,
    },
  });

  return Boolean(category);
};

/**
 * Checks whether a category slug is already registered.
 *
 * excludeId allows an existing category to retain its
 * current slug when updating other category information.
 */
export const categorySlugExistsService = async (
  slug: string,
  excludeId?: string
): Promise<boolean> => {
  const conditions: SQL[] = [
    eq(categories.slug, slug),
  ];

  if (excludeId) {
    conditions.push(ne(categories.id, excludeId));
  }

  const category = await db.query.categories.findFirst({
    where: and(...conditions),
    columns: {
      id: true,
    },
  });

  return Boolean(category);
};

/* =========================================================
   CATEGORY — USAGE
   ========================================================= */

/**
 * Counts everything that references a category:
 *
 * - Listings
 * - Service providers
 * - Services
 * - Businesses
 * - Business products
 * - Child categories
 *
 * Used to decide whether a category can be deleted or
 * have its type changed.
 */
export const getCategoryUsageService = async (
  id: string
): Promise<CategoryUsage> => {
  const [
    [listingResult],
    [providerResult],
    [serviceResult],
    [businessResult],
    [productResult],
    [childResult],
  ] = await Promise.all([
    db
      .select({ total: count() })
      .from(listings)
      .where(eq(listings.categoryId, id)),

    db
      .select({ total: count() })
      .from(serviceProviders)
      .where(eq(serviceProviders.categoryId, id)),

    db
      .select({ total: count() })
      .from(services)
      .where(eq(services.categoryId, id)),

    db
      .select({ total: count() })
      .from(businesses)
      .where(eq(businesses.categoryId, id)),

    db
      .select({ total: count() })
      .from(businessProducts)
      .where(eq(businessProducts.categoryId, id)),

    db
      .select({ total: count() })
      .from(categories)
      .where(eq(categories.parentId, id)),
  ]);

  const usage = {
    listings: Number(listingResult?.total ?? 0),
    serviceProviders: Number(providerResult?.total ?? 0),
    services: Number(serviceResult?.total ?? 0),
    businesses: Number(businessResult?.total ?? 0),
    businessProducts: Number(productResult?.total ?? 0),
    children: Number(childResult?.total ?? 0),
  };

  return {
    ...usage,
    total: Object.values(usage).reduce(
      (sum, value) => sum + value,
      0
    ),
  };
};

/* =========================================================
   CATEGORY — COUNT
   ========================================================= */

/**
 * Counts all categories.
 */
export const countCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(categories);

  return Number(result?.total ?? 0);
};

/**
 * Counts active categories.
 */
export const countActiveCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(categories)
    .where(eq(categories.isActive, true));

  return Number(result?.total ?? 0);
};

/**
 * Counts inactive categories.
 */
export const countInactiveCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(categories)
    .where(eq(categories.isActive, false));

  return Number(result?.total ?? 0);
};

/**
 * Counts root (top-level) categories.
 */
export const countRootCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(categories)
    .where(isNull(categories.parentId));

  return Number(result?.total ?? 0);
};

/* =========================================================
   CATEGORY — DASHBOARD STATISTICS
   ========================================================= */

/**
 * Retrieves category statistics for the admin dashboard.
 *
 * Useful for:
 * - Total categories
 * - Active categories
 * - Inactive categories
 * - Root categories
 * - Categories per type
 */
export const getCategoryStatsService = async (): Promise<CategoryStats> => {
  const [
    total,
    active,
    inactive,
    roots,
    byTypeRows,
  ] = await Promise.all([
    countCategoriesService(),
    countActiveCategoriesService(),
    countInactiveCategoriesService(),
    countRootCategoriesService(),
    db
      .select({
        type: categories.type,
        total: count(),
      })
      .from(categories)
      .groupBy(categories.type),
  ]);

  const byType = byTypeRows.reduce<Record<string, number>>(
    (acc, row) => {
      acc[row.type] = Number(row.total ?? 0);
      return acc;
    },
    {}
  );

  return {
    total,
    active,
    inactive,
    roots,
    byType,
  };
};

/* =========================================================
   CATEGORY — DISTINCT TYPES
   ========================================================= */

/**
 * Retrieves the category types that currently have
 * active categories.
 *
 * Useful for admin filter dropdowns.
 */
export const getCategoryTypesService = async (): Promise<CategoryType[]> => {
  const result = await db
    .selectDistinct({
      type: categories.type,
    })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.type));

  return result.map((item) => item.type);
};