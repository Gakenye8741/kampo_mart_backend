// categories.validator.ts
import { z } from "zod";
import { categoryTypeEnum } from "../drizzle/schema";

/* =========================================================
   REUSABLE VALIDATION HELPERS
   ========================================================= */

export const categoryIdSchema = z
  .string()
  .uuid("Invalid category ID");

export const categoryTypeSchema = z.enum(
  categoryTypeEnum.enumValues,
  { error: "Invalid category type" }
);

/**
 * Suggestion workflow statuses.
 * Kept as a local enum — it mirrors the `suggestion_status`
 * pgEnum in the schema.
 */
export const suggestionStatusSchema = z.enum([
  "pending",
  "approved",
  "rejected",
]);

const categoryNameSchema = z
  .string()
  .trim()
  .min(2, "Category name must contain at least 2 characters")
  .max(120, "Category name cannot exceed 120 characters");

const categorySlugSchema = z
  .string()
  .trim()
  .min(2, "Category slug must contain at least 2 characters")
  .max(120, "Category slug cannot exceed 120 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers and hyphens only"
  );

const categoryParentIdSchema = categoryIdSchema.nullable().optional();

const categoryIconUrlSchema = z
  .string()
  .trim()
  .url("Please provide a valid category icon URL")
  .nullable()
  .optional();

const categorySortOrderValueSchema = z
  .number({ error: "Sort order must be a number" })
  .int("Sort order must be an integer")
  .min(0, "Sort order cannot be negative")
  .max(100000, "Sort order cannot exceed 100000");

const suggestionNoteSchema = z
  .string()
  .trim()
  .min(10, "Please explain in at least 10 characters why this category is needed")
  .max(500, "Suggestion note cannot exceed 500 characters");

/* =========================================================
   CATEGORY — CREATE (ADMIN)
   ========================================================= */

/**
 * Admin-only: creates a live category.
 * Business people use suggestCategoryValidator instead.
 */
export const createCategoryValidator = z
  .object({
    name: categoryNameSchema,
    slug: categorySlugSchema.optional(),
    type: categoryTypeSchema,
    parentId: categoryParentIdSchema,
    iconUrl: categoryIconUrlSchema,
    sortOrder: categorySortOrderValueSchema.optional().default(0),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

/* =========================================================
   CATEGORY — SUGGEST (BUSINESS PEOPLE)
   ========================================================= */

/**
 * Business person suggests a new category.
 *
 * - Always created inactive + pending (service enforces this).
 * - Slug, sortOrder, isActive are NOT accepted from the client.
 * - `note` gives admin context when reviewing.
 */
export const suggestCategoryValidator = z
  .object({
    name: categoryNameSchema,
    type: categoryTypeSchema,
    parentId: categoryParentIdSchema,
    iconUrl: categoryIconUrlSchema,
    note: suggestionNoteSchema,
  })
  .strict();

/* =========================================================
   CATEGORY — UPDATE
   ========================================================= */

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
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  });

/* =========================================================
   CATEGORY — PARAM VALIDATION
   ========================================================= */

export const categoryIdValidator = z
  .object({ id: categoryIdSchema })
  .strict();

export const categorySlugParamValidator = z
  .object({ slug: categorySlugSchema })
  .strict();

export const categoryNameParamValidator = z
  .object({ name: categoryNameSchema })
  .strict();

export const categoryTypeParamValidator = z
  .object({ type: categoryTypeSchema })
  .strict();

/* =========================================================
   CATEGORY — LIST / QUERY
   ========================================================= */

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

const categorySortBySchema = z.enum([
  "name",
  "sortOrder",
  "createdAt",
  "type",
]);

const categorySortOrderSchema = z.enum(["asc", "desc"]);

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(["true", "false"])])
  .transform((v) => v === true || v === "true");

const parentIdQuerySchema = z
  .union([z.literal("root"), categoryIdSchema])
  .transform((v) => (v === "root" ? null : v));

export const listCategoriesValidator = z
  .object({
    search: z.string().trim().min(1).max(120).optional(),
    type: categoryTypeSchema.optional(),
    parentId: parentIdQuerySchema.optional(),
    isActive: booleanQuerySchema.optional(),
    suggestionStatus: suggestionStatusSchema.optional(), // admin only
    page: paginationSchema.shape.page,
    limit: paginationSchema.shape.limit,
    sortBy: categorySortBySchema.default("sortOrder"),
    sortOrder: categorySortOrderSchema.default("asc"),
  })
  .strict();

/* =========================================================
   CATEGORY — SEARCH
   ========================================================= */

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
   CATEGORY — TYPE / ROOT / CHILDREN / TREE / RELATIONS
   ========================================================= */

export const categoryRootsQueryValidator = z
  .object({ type: categoryTypeSchema.optional() })
  .strict();

export const categoryTreeQueryValidator = z
  .object({
    type: categoryTypeSchema.optional(),
    includeInactive: booleanQuerySchema.optional().default(false),
  })
  .strict();

export const categoryRelationsQueryValidator = z
  .object({
    activeOnly: booleanQuerySchema.optional().default(false),
  })
  .strict();

/* =========================================================
   CATEGORY — MOVE / REORDER
   ========================================================= */

export const moveCategoryValidator = z
  .object({ newParentId: categoryIdSchema.nullable() })
  .strict();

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
          new Set(items.map((i) => i.id)).size === items.length,
        "Duplicate category IDs are not allowed"
      ),
  })
  .strict();

/* =========================================================
   CATEGORY — STATUS MANAGEMENT
   ========================================================= */

export const updateCategoryStatusValidator = z
  .object({
    isActive: z.boolean({ error: "isActive must be a boolean" }),
  })
  .strict();

export const deactivateCategoryValidator = z
  .object({
    cascade: z.boolean().optional().default(false),
  })
  .strict();

/* =========================================================
   CATEGORY — SUGGESTION REVIEW (ADMIN)
   ========================================================= */

/**
 * Admin approves a suggested category.
 * Can override name / slug / parent / sortOrder before it goes live.
 */
export const approveCategorySuggestionValidator = z
  .object({
    name: categoryNameSchema.optional(),
    slug: categorySlugSchema.optional(),
    parentId: categoryParentIdSchema,
    sortOrder: categorySortOrderValueSchema.optional().default(0),
  })
  .strict();

/**
 * Admin rejects a suggested category.
 */
export const rejectCategorySuggestionValidator = z
  .object({
    reason: z
      .string()
      .trim()
      .min(5, "Please provide at least 5 characters explaining the rejection")
      .max(500)
      .optional(),
  })
  .strict();

/* =========================================================
   CATEGORY — BULK
   ========================================================= */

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

export type CreateCategoryInput = z.infer<typeof createCategoryValidator>;
export type SuggestCategoryInput = z.infer<typeof suggestCategoryValidator>;
export type UpdateCategoryInput = z.infer<typeof updateCategoryValidator>;
export type CategoryIdInput = z.infer<typeof categoryIdValidator>;
export type CategorySlugParam = z.infer<typeof categorySlugParamValidator>;
export type CategoryTypeParam = z.infer<typeof categoryTypeParamValidator>;
export type ListCategoriesQuery = z.infer<typeof listCategoriesValidator>;
export type SearchCategoriesQuery = z.infer<typeof searchCategoriesValidator>;
export type CategoryRootsQuery = z.infer<typeof categoryRootsQueryValidator>;
export type CategoryTreeQuery = z.infer<typeof categoryTreeQueryValidator>;
export type CategoryRelationsQuery = z.infer<typeof categoryRelationsQueryValidator>;
export type MoveCategoryInput = z.infer<typeof moveCategoryValidator>;
export type ReorderCategoriesInput = z.infer<typeof reorderCategoriesValidator>;
export type UpdateCategoryStatusInput = z.infer<typeof updateCategoryStatusValidator>;
export type DeactivateCategoryInput = z.infer<typeof deactivateCategoryValidator>;
export type BulkCategoryIdsInput = z.infer<typeof bulkCategoryIdsValidator>;
export type ApproveCategorySuggestionInput = z.infer<typeof approveCategorySuggestionValidator>;
export type RejectCategorySuggestionInput = z.infer<typeof rejectCategorySuggestionValidator>;