import { z } from "zod";
import { categoryTypeEnum } from "../drizzle/schema";


/* =========================================================
   REUSABLE VALIDATION HELPERS
   ========================================================= */

/**
 * UUID validation for category IDs.
 */
export const categoryIdSchema = z
  .string()
  .uuid("Invalid category ID");

/**
 * Category type validation.
 *
 * Uses the same values as the category_type pgEnum,
 * so the validator can never drift from the database:
 * marketplace, service, hostel, lost_found, project,
 * opportunity, deal, event, business
 */
export const categoryTypeSchema = z.enum(
  categoryTypeEnum.enumValues,
  {
    error: "Invalid category type",
  }
);

/**
 * Category name validation.
 */
const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Category name must contain at least 2 characters")
  .max(120, "Category name cannot exceed 120 characters");

/**
 * Category slug validation.
 *
 * Examples:
 * electronics
 * books-and-stationery
 * marketplace-electronics-phones
 */
const categorySlugSchema = z
  .string()
  .trim()
  .min(2, "Category slug must contain at least 2 characters")
  .max(120, "Category slug cannot exceed 120 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers and hyphens only"
  );

/**
 * Parent category validation.
 *
 * null = root category.
 */
const categoryParentIdSchema = categoryIdSchema
  .nullable()
  .optional();

/**
 * Icon URL validation.
 */
const categoryIconUrlSchema = z
  .string()
  .trim()
  .url("Please provide a valid category icon URL")
  .nullable()
  .optional();

/**
 * Sort order validation.
 */
const categorySortOrderValueSchema = z
  .number({
    error: "Sort order must be a number",
  })
  .int("Sort order must be an integer")
  .min(0, "Sort order cannot be negative")
  .max(100000, "Sort order cannot exceed 100000");

/* =========================================================
   CATEGORY — CREATE
   ========================================================= */

/**
 * Schema for creating a new category.
 *
 * Required:
 * - name
 * - type
 *
 * Optional:
 * - slug (auto-generated from name when omitted)
 * - parentId
 * - iconUrl
 * - sortOrder
 * - isActive
 *
 * When slug is omitted, call generateCategorySlugService(name)
 * in the controller before createCategoryService.
 */
export const createCategoryValidator = z
  .object({
    name: categoryNameSchema,

    slug: categorySlugSchema.optional(),

    type: categoryTypeSchema,

    parentId: categoryParentIdSchema,

    iconUrl: categoryIconUrlSchema,

    sortOrder: categorySortOrderValueSchema
      .optional()
      .default(0),

    isActive: z
      .boolean()
      .optional()
      .default(true),
  })
  .strict();

/* =========================================================
   CATEGORY — UPDATE
   ========================================================= */

/**
 * Schema for updating an existing category.
 *
 * Every field is optional, but at least one field
 * must be provided.
 *
 * ID and createdAt cannot be modified.
 *
 * parentId:
 * - omitted  -> parent unchanged
 * - null     -> move to root
 * - uuid     -> move under that parent
 */
export const updateCategoryValidator = z
  .object({
    name: categoryNameSchema.optional(),

    slug: categorySlugSchema.optional(),

    type: categoryTypeSchema.optional(),

    parentId: categoryParentIdSchema,

    iconUrl: categoryIconUrlSchema,

    sortOrder: categorySortOrderValueSchema.optional(),

    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "Provide at least one field to update",
    }
  );

/* =========================================================
   CATEGORY — PARAMETER VALIDATION
   ========================================================= */

/**
 * Validate category ID route parameters.
 *
 * Example:
 * /categories/:id
 */
export const categoryIdValidator = z
  .object({
    id: categoryIdSchema,
  })
  .strict();

/**
 * Validate category slug route parameters.
 *
 * Example:
 * /categories/slug/:slug
 */
export const categorySlugParamValidator = z
  .object({
    slug: categorySlugSchema,
  })
  .strict();

/**
 * Validate category name route parameters.
 */
export const categoryNameParamValidator = z
  .object({
    name: categoryNameSchema,
  })
  .strict();

/**
 * Validate category type route parameters.
 *
 * Example:
 * /categories/type/:type
 */
export const categoryTypeParamValidator = z
  .object({
    type: categoryTypeSchema,
  })
  .strict();

/* =========================================================
   CATEGORY — LIST / QUERY PARAMETERS
   ========================================================= */

/**
 * Reusable pagination schemas.
 */
const paginationSchema = z.object({
  page: z.coerce
    .number()
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .default(1),

  limit: z.coerce
    .number()
    .int("Limit must be an integer")
    .min(1, "Limit must be at least 1")
    .max(100, "Limit cannot exceed 100")
    .default(20),
});

/**
 * Category list sorting fields.
 */
const categorySortBySchema = z.enum([
  "name",
  "sortOrder",
  "createdAt",
  "type",
]);

/**
 * Category sorting direction.
 */
const categorySortOrderSchema = z.enum([
  "asc",
  "desc",
]);

/**
 * Transform URL query booleans into actual booleans.
 *
 * Supports:
 * true, false, "true", "false"
 */
const booleanQuerySchema = z
  .union([
    z.boolean(),
    z.enum(["true", "false"]),
  ])
  .transform((value) => value === true || value === "true");

/**
 * Parent filter for URL queries.
 *
 * - "root"  -> top-level categories only (becomes null)
 * - uuid    -> direct children of that parent
 * - omitted -> any category
 *
 * Matches ListCategoriesFilters.parentId in the service.
 */
const parentIdQuerySchema = z
  .union([
    z.literal("root"),
    categoryIdSchema,
  ])
  .transform((value) => (value === "root" ? null : value));

/**
 * Full category listing query.
 *
 * Examples:
 * GET /categories?page=1&limit=10
 * GET /categories?search=phone
 * GET /categories?type=marketplace&parentId=root
 * GET /categories?parentId=<uuid>&isActive=true
 * GET /categories?sortBy=sortOrder&sortOrder=asc
 */
export const listCategoriesValidator = z
  .object({
    search: z
      .string()
      .trim()
      .min(1, "Search cannot be empty")
      .max(120, "Search cannot exceed 120 characters")
      .optional(),

    type: categoryTypeSchema.optional(),

    parentId: parentIdQuerySchema.optional(),

    isActive: booleanQuerySchema.optional(),

    page: paginationSchema.shape.page,

    limit: paginationSchema.shape.limit,

    sortBy: categorySortBySchema.default("sortOrder"),

    sortOrder: categorySortOrderSchema.default("asc"),
  })
  .strict();

/* =========================================================
   CATEGORY — SEARCH
   ========================================================= */

/**
 * Search-specific query validation.
 *
 * Example:
 * GET /categories/search?search=phones&type=marketplace
 */
export const searchCategoriesValidator = z
  .object({
    search: z
      .string()
      .trim()
      .min(2, "Search must contain at least 2 characters")
      .max(120, "Search cannot exceed 120 characters"),

    type: categoryTypeSchema.optional(),

    page: paginationSchema.shape.page,

    limit: paginationSchema.shape.limit,
  })
  .strict();

/* =========================================================
   CATEGORY — TYPE / ROOT / CHILDREN / TREE
   ========================================================= */

/**
 * Optional type filter for root categories.
 *
 * Example:
 * GET /categories/roots?type=service
 */
export const categoryRootsQueryValidator = z
  .object({
    type: categoryTypeSchema.optional(),
  })
  .strict();

/**
 * Category tree query.
 *
 * Examples:
 * GET /categories/tree
 * GET /categories/tree?type=marketplace
 * GET /categories/tree?includeInactive=true   (admin only)
 */
export const categoryTreeQueryValidator = z
  .object({
    type: categoryTypeSchema.optional(),

    includeInactive: booleanQuerySchema
      .optional()
      .default(false),
  })
  .strict();

/**
 * Relations query (parent + children).
 *
 * Example:
 * GET /categories/:id?activeOnly=true
 */
export const categoryRelationsQueryValidator = z
  .object({
    activeOnly: booleanQuerySchema
      .optional()
      .default(false),
  })
  .strict();

/* =========================================================
   CATEGORY — MOVE
   ========================================================= */

/**
 * Move a category under a new parent.
 *
 * newParentId:
 * - uuid -> make it a child of that category
 * - null -> make it a root category
 */
export const moveCategoryValidator = z
  .object({
    newParentId: categoryIdSchema.nullable(),
  })
  .strict();

/* =========================================================
   CATEGORY — REORDER
   ========================================================= */

/**
 * Bulk reorder categories.
 *
 * Matches ReorderCategoryItem[] in the service.
 */
export const reorderCategoriesValidator = z
  .object({
    items: z
      .array(
        z
          .object({
            id: categoryIdSchema,
            sortOrder: categorySortOrderValueSchema,
          })
          .strict()
      )
      .min(1, "At least one category is required")
      .max(200, "You cannot reorder more than 200 categories at once")
      .refine(
        (items) =>
          new Set(items.map((item) => item.id)).size === items.length,
        "Duplicate category IDs are not allowed"
      ),
  })
  .strict();

/* =========================================================
   CATEGORY — STATUS MANAGEMENT
   ========================================================= */

/**
 * Activate/deactivate category request.
 */
export const updateCategoryStatusValidator = z
  .object({
    isActive: z.boolean({
      error: "isActive must be a boolean",
    }),
  })
  .strict();

/**
 * Deactivate category request.
 *
 * cascade = true also deactivates all descendants.
 */
export const deactivateCategoryValidator = z
  .object({
    cascade: z
      .boolean({
        error: "cascade must be a boolean",
      })
      .optional()
      .default(false),
  })
  .strict();

/* =========================================================
   CATEGORY — BULK ID VALIDATION
   ========================================================= */

/**
 * Validate multiple category IDs.
 *
 * Useful for future bulk admin operations.
 */
export const bulkCategoryIdsValidator = z
  .object({
    categoryIds: z
      .array(categoryIdSchema)
      .min(1, "At least one category ID is required")
      .max(100, "You cannot process more than 100 categories at once")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate category IDs are not allowed"
      ),
  })
  .strict();

/* =========================================================
   INFERRED TYPES
   ========================================================= */

export type CreateCategoryInput = z.infer<
  typeof createCategoryValidator
>;

export type UpdateCategoryInput = z.infer<
  typeof updateCategoryValidator
>;

export type CategoryIdInput = z.infer<
  typeof categoryIdValidator
>;

export type CategorySlugParam = z.infer<
  typeof categorySlugParamValidator
>;

export type CategoryTypeParam = z.infer<
  typeof categoryTypeParamValidator
>;

export type ListCategoriesQuery = z.infer<
  typeof listCategoriesValidator
>;

export type SearchCategoriesQuery = z.infer<
  typeof searchCategoriesValidator
>;

export type CategoryRootsQuery = z.infer<
  typeof categoryRootsQueryValidator
>;

export type CategoryTreeQuery = z.infer<
  typeof categoryTreeQueryValidator
>;

export type CategoryRelationsQuery = z.infer<
  typeof categoryRelationsQueryValidator
>;

export type MoveCategoryInput = z.infer<
  typeof moveCategoryValidator
>;

export type ReorderCategoriesInput = z.infer<
  typeof reorderCategoriesValidator
>;

export type UpdateCategoryStatusInput = z.infer<
  typeof updateCategoryStatusValidator
>;

export type DeactivateCategoryInput = z.infer<
  typeof deactivateCategoryValidator
>;

export type BulkCategoryIdsInput = z.infer<
  typeof bulkCategoryIdsValidator
>;