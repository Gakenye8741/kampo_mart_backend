// categories.service.ts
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
 * Suggestion workflow status.
 * Mirrors the suggestion_status pgEnum in the schema.
 */
export type SuggestionStatus = "pending" | "approved" | "rejected";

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
 * parentId:
 * - undefined  -> any category
 * - null       -> root categories only
 * - string     -> direct children of that parent
 *
 * suggestionStatus:
 * - admin-only filter; omit on public endpoints.
 */
export interface ListCategoriesFilters {
  search?: string;
  type?: CategoryType;
  parentId?: string | null;
  isActive?: boolean;
  suggestionStatus?: SuggestionStatus;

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
 * Category with its `parent` and `children` relations.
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
 * Prevents clients from changing id / createdAt.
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
  pendingSuggestions: number;
  byType: Record<string, number>;
}

/**
 * Payload for a business person suggesting a category.
 */
export interface SuggestCategoryPayload {
  name: string;
  type: CategoryType;
  parentId?: string | null;
  iconUrl?: string | null;
  note: string;
  suggestedBy: string;
}

/**
 * Admin overrides when approving a suggestion.
 */
export interface ApproveSuggestionPayload {
  name?: string;
  slug?: string;
  parentId?: string | null;
  sortOrder?: number;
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

const normalizePagination = (page?: number, limit?: number) => {
  const safePage =
    Number.isFinite(page) && page ? Math.max(1, Math.floor(page)) : 1;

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

const slugify = (input: string): string =>
  input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);

const buildCategoryConditions = (
  filters: Partial<ListCategoriesFilters>
): SQL[] => {
  const conditions: SQL[] = [];
  const { search, type, parentId, isActive, suggestionStatus } = filters;

  if (search?.trim()) {
    const searchTerm = `%${search.trim()}%`;
    const searchCondition = or(
      ilike(categories.name, searchTerm),
      ilike(categories.slug, searchTerm)
    );
    if (searchCondition) conditions.push(searchCondition);
  }

  if (type) conditions.push(eq(categories.type, type));

  if (parentId === null) conditions.push(isNull(categories.parentId));
  else if (typeof parentId === "string")
    conditions.push(eq(categories.parentId, parentId));

  if (isActive !== undefined)
    conditions.push(eq(categories.isActive, isActive));

  if (suggestionStatus)
    conditions.push(eq(categories.suggestionStatus, suggestionStatus));

  return conditions;
};

const getCategorySortColumn = (sortBy: CategorySortBy = "sortOrder") => {
  const columns = {
    name: categories.name,
    sortOrder: categories.sortOrder,
    createdAt: categories.createdAt,
    type: categories.type,
  };
  return columns[sortBy] ?? categories.sortOrder;
};

const findCategoryOrThrow = async (
  id: string
): Promise<TSelectCategory> => {
  const category = await db.query.categories.findFirst({
    where: eq(categories.id, id),
  });
  if (!category) throw new Error("Category not found");
  return category;
};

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

const getCategorySubtreeDepth = async (id: string): Promise<number> => {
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

const assertValidParent = async (
  parentId: string,
  type: CategoryType,
  selfId?: string
): Promise<void> => {
  if (selfId && parentId === selfId)
    throw new Error("A category cannot be its own parent");

  const parent = await db.query.categories.findFirst({
    where: eq(categories.id, parentId),
  });

  if (!parent) throw new Error("Parent category not found");

  if (parent.type !== type)
    throw new Error(
      `Parent category type (${parent.type}) must match category type (${type})`
    );

  const ancestors = await findCategoryAncestors(parentId);

  if (selfId && ancestors.some((ancestor) => ancestor.id === selfId))
    throw new Error(
      "A category cannot be moved under one of its own descendants"
    );

  const parentDepth = ancestors.length + 1;
  const subtreeDepth = selfId
    ? await getCategorySubtreeDepth(selfId)
    : 1;

  if (parentDepth + subtreeDepth > MAX_CATEGORY_DEPTH)
    throw new Error(
      `Categories can only be nested ${MAX_CATEGORY_DEPTH} levels deep`
    );
};

const buildCategoryTree = (
  rows: TSelectCategory[]
): CategoryNode[] => {
  const map = new Map<string, CategoryNode>();

  rows.forEach((row) => {
    map.set(row.id, { ...row, children: [] });
  });

  const roots: CategoryNode[] = [];

  for (const node of map.values()) {
    const parent = node.parentId ? map.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  return roots;
};

/* =========================================================
   CATEGORY — SLUG GENERATION
   ========================================================= */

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
   CATEGORY — CREATE (ADMIN)
   ========================================================= */

export const createCategoryService = async (
  category: TInsertCategory
): Promise<TSelectCategory> => {
  if (!category.name?.trim())
    throw new Error("Category name is required");

  const existingSlug = await categorySlugExistsService(category.slug);
  if (existingSlug)
    throw new Error("A category with this slug already exists");

  if (category.parentId)
    await assertValidParent(category.parentId, category.type);

  const [newCategory] = await db
    .insert(categories)
    .values({
      ...category,
      name: category.name.trim(),
      // Admin-created categories are always approved + live.
      suggestionStatus: "approved",
    })
    .returning();

  if (!newCategory) throw new Error("Failed to create category");
  return newCategory;
};

/* =========================================================
   CATEGORY — SUGGEST (BUSINESS PEOPLE)
   ========================================================= */

/**
 * Business person suggests a new category.
 *
 * Always created with:
 * - isActive = false       (hidden from public pickers)
 * - suggestionStatus = 'pending'
 * - suggestedBy = userId
 *
 * Admin review is required before it goes live.
 */
export const suggestCategoryService = async (
  payload: SuggestCategoryPayload
): Promise<TSelectCategory> => {
  if (!payload.name?.trim())
    throw new Error("Category name is required");
  if (!payload.note?.trim())
    throw new Error("A short reason is required");

  const existing = await getCategoryByNameService(
    payload.name,
    payload.type,
    payload.parentId ?? undefined
  );

  if (existing)
    throw new Error(
      "A similar category already exists. Please use the existing one."
    );

  if (payload.parentId)
    await assertValidParent(payload.parentId, payload.type);

  const slug = await generateCategorySlugService(payload.name);

  const [suggested] = await db
    .insert(categories)
    .values({
      name: payload.name.trim(),
      slug,
      type: payload.type,
      parentId: payload.parentId ?? null,
      iconUrl: payload.iconUrl ?? null,
      sortOrder: 0,
      isActive: false,
      suggestionStatus: "pending",
      suggestedBy: payload.suggestedBy,
      suggestionNote: payload.note.trim(),
    })
    .returning();

  if (!suggested) throw new Error("Failed to submit category suggestion");
  return suggested;
};

/* =========================================================
   CATEGORY — APPROVE / REJECT SUGGESTION (ADMIN)
   ========================================================= */

/**
 * Admin approves a pending suggestion.
 *
 * Can override name / slug / parentId / sortOrder
 * before the category becomes live.
 */
export const approveCategorySuggestionService = async (
  id: string,
  overrides: ApproveSuggestionPayload = {}
): Promise<TSelectCategory> => {
  const category = await findCategoryOrThrow(id);

  if (category.suggestionStatus !== "pending")
    throw new Error("Only pending suggestions can be approved");

  const finalName = overrides.name?.trim() || category.name;
  const finalParentId =
    overrides.parentId !== undefined
      ? overrides.parentId
      : category.parentId;

  if (finalParentId)
    await assertValidParent(finalParentId, category.type, id);

  const finalSlug =
    overrides.slug ||
    (finalName !== category.name
      ? await generateCategorySlugService(finalName, id)
      : category.slug);

  const [approved] = await db
    .update(categories)
    .set({
      name: finalName,
      slug: finalSlug,
      parentId: finalParentId,
      sortOrder: overrides.sortOrder ?? category.sortOrder,
      isActive: true,
      suggestionStatus: "approved",
      suggestionNote: null,
      suggestionReviewedAt: new Date(),
    })
    .where(eq(categories.id, id))
    .returning();

  if (!approved) throw new Error("Failed to approve suggestion");
  return approved;
};

/**
 * Admin rejects a pending suggestion.
 * The row is kept for audit history but stays inactive.
 */
export const rejectCategorySuggestionService = async (
  id: string,
  reason?: string
): Promise<TSelectCategory> => {
  const category = await findCategoryOrThrow(id);

  if (category.suggestionStatus !== "pending")
    throw new Error("Only pending suggestions can be rejected");

  const [rejected] = await db
    .update(categories)
    .set({
      isActive: false,
      suggestionStatus: "rejected",
      suggestionNote: reason?.trim() || category.suggestionNote,
      suggestionReviewedAt: new Date(),
    })
    .where(eq(categories.id, id))
    .returning();

  if (!rejected) throw new Error("Failed to reject suggestion");
  return rejected;
};

/**
 * Admin queue: list all pending suggestions.
 * Sorted oldest-first so nothing is missed.
 */
export const listPendingSuggestionsService = async (
  page = 1,
  limit = 20
): Promise<PaginatedCategories> => {
  return listCategoriesService({
    suggestionStatus: "pending",
    isActive: false,
    page,
    limit,
    sortBy: "createdAt",
    sortOrder: "asc",
  });
};

/**
 * Business dashboard: a user's own suggestion history.
 */
export const listUserSuggestionsService = async (
  userId: string,
  page = 1,
  limit = 20
): Promise<PaginatedCategories> => {
  const { page: safePage, limit: safeLimit, offset } =
    normalizePagination(page, limit);

  const whereCondition = eq(categories.suggestedBy, userId);

  const [data, totalResult] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(whereCondition)
      .orderBy(desc(categories.createdAt))
      .limit(safeLimit)
      .offset(offset),
    db.select({ total: count() }).from(categories).where(whereCondition),
  ]);

  const total = Number(totalResult[0]?.total ?? 0);
  const totalPages = Math.ceil(total / safeLimit);

  return {
    data,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPreviousPage: safePage > 1,
    },
  };
};

/* =========================================================
   CATEGORY — READ BY ID
   ========================================================= */

export const getCategoryByIdService = async (
  id: string
): Promise<TSelectCategory | undefined> =>
  db.query.categories.findFirst({ where: eq(categories.id, id) });

export const getActiveCategoryByIdService = async (
  id: string
): Promise<TSelectCategory | undefined> =>
  db.query.categories.findFirst({
    where: and(eq(categories.id, id), eq(categories.isActive, true)),
  });

export const getCategoryWithRelationsByIdService = async (
  id: string,
  activeOnly = false
): Promise<CategoryWithRelations | undefined> =>
  db.query.categories.findFirst({
    where: activeOnly
      ? and(eq(categories.id, id), eq(categories.isActive, true))
      : eq(categories.id, id),
    with: {
      parent: true,
      children: {
        where: activeOnly ? eq(categories.isActive, true) : undefined,
        orderBy: [asc(categories.sortOrder), asc(categories.name)],
      },
    },
  });

/* =========================================================
   CATEGORY — READ BY SLUG
   ========================================================= */

export const getCategoryBySlugService = async (
  slug: string
): Promise<TSelectCategory | undefined> =>
  db.query.categories.findFirst({ where: eq(categories.slug, slug) });

export const getActiveCategoryBySlugService = async (
  slug: string
): Promise<TSelectCategory | undefined> =>
  db.query.categories.findFirst({
    where: and(eq(categories.slug, slug), eq(categories.isActive, true)),
  });

export const getCategoryWithRelationsBySlugService = async (
  slug: string,
  activeOnly = false
): Promise<CategoryWithRelations | undefined> =>
  db.query.categories.findFirst({
    where: activeOnly
      ? and(eq(categories.slug, slug), eq(categories.isActive, true))
      : eq(categories.slug, slug),
    with: {
      parent: true,
      children: {
        where: activeOnly ? eq(categories.isActive, true) : undefined,
        orderBy: [asc(categories.sortOrder), asc(categories.name)],
      },
    },
  });

/* =========================================================
   CATEGORY — READ BY NAME
   ========================================================= */

export const getCategoryByNameService = async (
  name: string,
  type?: CategoryType,
  parentId?: string | null
): Promise<TSelectCategory | undefined> => {
  const conditions: SQL[] = [ilike(categories.name, name.trim())];

  if (type) conditions.push(eq(categories.type, type));

  if (parentId === null) conditions.push(isNull(categories.parentId));
  else if (typeof parentId === "string")
    conditions.push(eq(categories.parentId, parentId));

  return db.query.categories.findFirst({ where: and(...conditions) });
};

/* =========================================================
   CATEGORY — LIST / SEARCH / FILTER / PAGINATION
   ========================================================= */

export const listCategoriesService = async (
  filters: ListCategoriesFilters = {}
): Promise<PaginatedCategories> => {
  const { page, limit, offset } = normalizePagination(
    filters.page,
    filters.limit
  );

  const conditions = buildCategoryConditions(filters);
  const whereCondition = conditions.length > 0 ? and(...conditions) : undefined;

  const sortColumn = getCategorySortColumn(filters.sortBy);
  const primaryOrder =
    filters.sortOrder === "desc" ? desc(sortColumn) : asc(sortColumn);

  const [data, totalResult] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(whereCondition)
      .orderBy(primaryOrder, asc(categories.name))
      .limit(limit)
      .offset(offset),
    db.select({ total: count() }).from(categories).where(whereCondition),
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
   CATEGORY — LIST ACTIVE / INACTIVE
   ========================================================= */

export const getActiveCategoriesService = async (
  filters: Omit<ListCategoriesFilters, "isActive"> = {}
): Promise<PaginatedCategories> =>
  listCategoriesService({ ...filters, isActive: true });

export const getInactiveCategoriesService = async (
  filters: Omit<ListCategoriesFilters, "isActive"> = {}
): Promise<PaginatedCategories> =>
  listCategoriesService({ ...filters, isActive: false });

/* =========================================================
   CATEGORY — SEARCH
   ========================================================= */

export const searchCategoriesService = async (
  search: string,
  type?: CategoryType,
  page = 1,
  limit = 20
): Promise<PaginatedCategories> => {
  if (!search.trim()) throw new Error("Search term is required");
  return listCategoriesService({ search, type, page, limit });
};

/* =========================================================
   CATEGORY — FILTER BY TYPE
   ========================================================= */

export const getCategoriesByTypeService = async (
  type: CategoryType
): Promise<TSelectCategory[]> =>
  db
    .select()
    .from(categories)
    .where(and(eq(categories.type, type), eq(categories.isActive, true)))
    .orderBy(asc(categories.sortOrder), asc(categories.name));

/* =========================================================
   CATEGORY — ROOT & CHILD CATEGORIES
   ========================================================= */

export const getRootCategoriesService = async (
  type?: CategoryType
): Promise<TSelectCategory[]> => {
  const conditions: SQL[] = [
    isNull(categories.parentId),
    eq(categories.isActive, true),
  ];

  if (type) conditions.push(eq(categories.type, type));

  return db
    .select()
    .from(categories)
    .where(and(...conditions))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
};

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

export const getCategoryTreeService = async (
  type?: CategoryType,
  includeInactive = false
): Promise<CategoryNode[]> => {
  const conditions: SQL[] = [];

  if (type) conditions.push(eq(categories.type, type));
  if (!includeInactive) conditions.push(eq(categories.isActive, true));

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

export const getCategoryAndDescendantIdsService = async (
  id: string
): Promise<string[]> => {
  const descendants = await getCategoryDescendantIdsService(id);
  return [id, ...descendants];
};

/* =========================================================
   CATEGORY — UPDATE
   ========================================================= */

export const updateCategoryService = async (
  id: string,
  updates: UpdateCategoryPayload
): Promise<TSelectCategory> => {
  const existing = await findCategoryOrThrow(id);

  if (Object.keys(updates).length === 0)
    throw new Error("No category information provided for update");

  if (updates.name !== undefined && !updates.name.trim())
    throw new Error("Category name cannot be empty");

  if (updates.slug !== undefined) {
    const existingSlug = await categorySlugExistsService(updates.slug, id);
    if (existingSlug)
      throw new Error("Another category is already using this slug");
  }

  const nextType = updates.type ?? existing.type;
  const typeChanged =
    updates.type !== undefined && updates.type !== existing.type;

  if (typeChanged) {
    const usage = await getCategoryUsageService(id);
    if (usage.total > 0)
      throw new Error(
        "Cannot change the type of a category that has children or is in use"
      );
  }

  if (
    updates.parentId !== undefined &&
    updates.parentId !== existing.parentId
  ) {
    if (updates.parentId)
      await assertValidParent(updates.parentId, nextType, id);
  } else if (typeChanged && existing.parentId) {
    await assertValidParent(existing.parentId, nextType, id);
  }

  const [updatedCategory] = await db
    .update(categories)
    .set({
      ...updates,
      ...(updates.name !== undefined ? { name: updates.name.trim() } : {}),
    })
    .where(eq(categories.id, id))
    .returning();

  if (!updatedCategory) throw new Error("Failed to update category");
  return updatedCategory;
};

/* =========================================================
   CATEGORY — MOVE
   ========================================================= */

export const moveCategoryService = async (
  id: string,
  newParentId: string | null
): Promise<TSelectCategory> =>
  updateCategoryService(id, { parentId: newParentId });

/* =========================================================
   CATEGORY — REORDER
   ========================================================= */

export const reorderCategoriesService = async (
  items: ReorderCategoryItem[]
): Promise<void> => {
  if (items.length === 0)
    throw new Error("No categories provided for reordering");

  const ids = items.map((item) => item.id);

  const existing = await db
    .select({ id: categories.id })
    .from(categories)
    .where(inArray(categories.id, ids));

  if (existing.length !== new Set(ids).size)
    throw new Error("One or more categories were not found");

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
   CATEGORY — ACTIVATE / DEACTIVATE
   ========================================================= */

export const activateCategoryService = async (
  id: string
): Promise<TSelectCategory> => {
  const [activated] = await db
    .update(categories)
    .set({ isActive: true })
    .where(eq(categories.id, id))
    .returning();

  if (!activated)
    throw new Error("Category not found or activation failed");

  return activated;
};

export const deactivateCategoryService = async (
  id: string,
  cascade = false
): Promise<TSelectCategory> => {
  const [deactivated] = await db
    .update(categories)
    .set({ isActive: false })
    .where(eq(categories.id, id))
    .returning();

  if (!deactivated)
    throw new Error("Category not found or deactivation failed");

  if (cascade) {
    const descendantIds = await getCategoryDescendantIdsService(id);
    if (descendantIds.length > 0) {
      await db
        .update(categories)
        .set({ isActive: false })
        .where(inArray(categories.id, descendantIds));
    }
  }

  return deactivated;
};

/* =========================================================
   CATEGORY — DELETE
   ========================================================= */

export const deleteCategoryService = async (
  id: string
): Promise<TSelectCategory> => {
  const category = await findCategoryOrThrow(id);
  const usage = await getCategoryUsageService(id);

  if (usage.total > 0)
    throw new Error(
      "Category is in use and cannot be deleted. Deactivate it instead, or reassign its items and children first"
    );

  const [deleted] = await db
    .delete(categories)
    .where(eq(categories.id, id))
    .returning();

  if (!deleted) throw new Error("Failed to delete category");
  return category;
};

/* =========================================================
   CATEGORY — CHECK EXISTENCE
   ========================================================= */

export const categoryExistsService = async (
  id: string
): Promise<boolean> => {
  const category = await db.query.categories.findFirst({
    where: eq(categories.id, id),
    columns: { id: true },
  });
  return Boolean(category);
};

export const categorySlugExistsService = async (
  slug: string,
  excludeId?: string
): Promise<boolean> => {
  const conditions: SQL[] = [eq(categories.slug, slug)];
  if (excludeId) conditions.push(ne(categories.id, excludeId));

  const category = await db.query.categories.findFirst({
    where: and(...conditions),
    columns: { id: true },
  });
  return Boolean(category);
};

/* =========================================================
   CATEGORY — USAGE
   ========================================================= */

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
    db.select({ total: count() }).from(listings).where(eq(listings.categoryId, id)),
    db.select({ total: count() }).from(serviceProviders).where(eq(serviceProviders.categoryId, id)),
    db.select({ total: count() }).from(services).where(eq(services.categoryId, id)),
    db.select({ total: count() }).from(businesses).where(eq(businesses.categoryId, id)),
    db.select({ total: count() }).from(businessProducts).where(eq(businessProducts.categoryId, id)),
    db.select({ total: count() }).from(categories).where(eq(categories.parentId, id)),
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
    total: Object.values(usage).reduce((sum, v) => sum + v, 0),
  };
};

/* =========================================================
   CATEGORY — COUNT
   ========================================================= */

export const countCategoriesService = async (): Promise<number> => {
  const [result] = await db.select({ total: count() }).from(categories);
  return Number(result?.total ?? 0);
};

export const countActiveCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({ total: count() })
    .from(categories)
    .where(eq(categories.isActive, true));
  return Number(result?.total ?? 0);
};

export const countInactiveCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({ total: count() })
    .from(categories)
    .where(eq(categories.isActive, false));
  return Number(result?.total ?? 0);
};

export const countRootCategoriesService = async (): Promise<number> => {
  const [result] = await db
    .select({ total: count() })
    .from(categories)
    .where(isNull(categories.parentId));
  return Number(result?.total ?? 0);
};

export const countPendingSuggestionsService = async (): Promise<number> => {
  const [result] = await db
    .select({ total: count() })
    .from(categories)
    .where(eq(categories.suggestionStatus, "pending"));
  return Number(result?.total ?? 0);
};

/* =========================================================
   CATEGORY — DASHBOARD STATISTICS
   ========================================================= */

export const getCategoryStatsService = async (): Promise<CategoryStats> => {
  const [total, active, inactive, roots, pendingSuggestions, byTypeRows] =
    await Promise.all([
      countCategoriesService(),
      countActiveCategoriesService(),
      countInactiveCategoriesService(),
      countRootCategoriesService(),
      countPendingSuggestionsService(),
      db
        .select({ type: categories.type, total: count() })
        .from(categories)
        .groupBy(categories.type),
    ]);

  const byType = byTypeRows.reduce<Record<string, number>>((acc, row) => {
    acc[row.type] = Number(row.total ?? 0);
    return acc;
  }, {});

  return { total, active, inactive, roots, pendingSuggestions, byType };
};

/* =========================================================
   CATEGORY — DISTINCT TYPES
   ========================================================= */

export const getCategoryTypesService = async (): Promise<CategoryType[]> => {
  const result = await db
    .selectDistinct({ type: categories.type })
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.type));

  return result.map((item) => item.type);
};