
import { z } from "zod";

/* =========================================================
   REUSABLE VALIDATION HELPERS
   ========================================================= */

/**
 * UUID validation for campus IDs.
 */
export const campusIdSchema = z
  .string()
  .uuid("Invalid campus ID");

/**
 * Campus name validation.
 */
const campusNameSchema = z
  .string()
  .trim()
  .min(3, "Campus name must contain at least 3 characters")
  .max(255, "Campus name cannot exceed 255 characters");

/**
 * Campus slug validation.
 *
 * Examples:
 * university-of-nairobi
 * kenyatta-university
 * jkuat
 */
const campusSlugSchema = z
  .string()
  .trim()
  .min(2, "Campus slug must contain at least 2 characters")
  .max(255, "Campus slug cannot exceed 255 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers and hyphens only"
  );

/**
 * County validation.
 */
const campusCountySchema = z
  .string()
  .trim()
  .min(2, "County must contain at least 2 characters")
  .max(120, "County cannot exceed 120 characters")
  .nullable()
  .optional();

/**
 * Town validation.
 */
const campusTownSchema = z
  .string()
  .trim()
  .min(2, "Town must contain at least 2 characters")
  .max(120, "Town cannot exceed 120 characters")
  .nullable()
  .optional();

/**
 * Address validation.
 */
const campusAddressSchema = z
  .string()
  .trim()
  .min(3, "Address must contain at least 3 characters")
  .nullable()
  .optional();

/**
 * Logo URL validation.
 */
const campusLogoUrlSchema = z
  .string()
  .trim()
  .url("Please provide a valid campus logo URL")
  .nullable()
  .optional();

/* =========================================================
   CAMPUS — CREATE
   ========================================================= */

/**
 * Schema for registering a new campus.
 *
 * Required:
 * - name
 * - slug
 *
 * Optional:
 * - county
 * - town
 * - address
 * - logoUrl
 * - isActive
 */
export const createCampusValidator = z
  .object({
    name: campusNameSchema,

    slug: campusSlugSchema,

    county: campusCountySchema,

    town: campusTownSchema,

    address: campusAddressSchema,

    logoUrl: campusLogoUrlSchema,

    isActive: z
      .boolean()
      .optional()
      .default(true),
  })
  .strict();

/* =========================================================
   CAMPUS — UPDATE
   ========================================================= */

/**
 * Schema for updating an existing campus.
 *
 * Every field is optional, but at least one field
 * must be provided.
 *
 * ID and createdAt cannot be modified.
 */
export const updateCampusValidator = z
  .object({
    name: campusNameSchema.optional(),

    slug: campusSlugSchema.optional(),

    county: campusCountySchema,

    town: campusTownSchema,

    address: campusAddressSchema,

    logoUrl: campusLogoUrlSchema,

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
   CAMPUS — PARAMETER VALIDATION
   ========================================================= */

/**
 * Validate campus ID route parameters.
 *
 * Example:
 * /campuses/:id
 */
export const campusIdValidator = z
  .object({
    id: campusIdSchema,
  })
  .strict();

/**
 * Validate campus slug route parameters.
 *
 * Example:
 * /campuses/slug/:slug
 */
export const campusSlugParamValidator = z
  .object({
    slug: campusSlugSchema,
  })
  .strict();

/**
 * Validate campus name route parameters.
 */
export const campusNameParamValidator = z
  .object({
    name: campusNameSchema,
  })
  .strict();

/* =========================================================
   CAMPUS — LIST / QUERY PARAMETERS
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
 * Campus list sorting fields.
 */
const campusSortBySchema = z.enum([
  "name",
  "createdAt",
  "updatedAt",
  "county",
  "town",
]);

/**
 * Campus sorting direction.
 */
const campusSortOrderSchema = z.enum([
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
 * Full campus listing query.
 *
 * Examples:
 * GET /campuses?page=1&limit=10
 * GET /campuses?search=nairobi
 * GET /campuses?county=Nairobi&isActive=true
 * GET /campuses?sortBy=name&sortOrder=asc
 */
export const listCampusesValidator = z
  .object({
    search: z
      .string()
      .trim()
      .min(1, "Search cannot be empty")
      .max(255, "Search cannot exceed 255 characters")
      .optional(),

    county: z
      .string()
      .trim()
      .min(1, "County cannot be empty")
      .max(120, "County cannot exceed 120 characters")
      .optional(),

    town: z
      .string()
      .trim()
      .min(1, "Town cannot be empty")
      .max(120, "Town cannot exceed 120 characters")
      .optional(),

    isActive: booleanQuerySchema.optional(),

    page: paginationSchema.shape.page,

    limit: paginationSchema.shape.limit,

    sortBy: campusSortBySchema.default("name"),

    sortOrder: campusSortOrderSchema.default("asc"),
  })
  .strict();

/* =========================================================
   CAMPUS — SEARCH
   ========================================================= */

/**
 * Search-specific query validation.
 *
 * Example:
 * GET /campuses/search?search=kenyatta
 */
export const searchCampusesValidator = z
  .object({
    search: z
      .string()
      .trim()
      .min(2, "Search must contain at least 2 characters")
      .max(255, "Search cannot exceed 255 characters"),

    page: paginationSchema.shape.page,

    limit: paginationSchema.shape.limit,
  })
  .strict();

/* =========================================================
   CAMPUS — COUNTY FILTER
   ========================================================= */

/**
 * Filter campuses by county.
 */
export const campusCountyValidator = z
  .object({
    county: z
      .string()
      .trim()
      .min(2, "County must contain at least 2 characters")
      .max(120, "County cannot exceed 120 characters"),
  })
  .strict();

/* =========================================================
   CAMPUS — TOWN FILTER
   ========================================================= */

/**
 * Filter campuses by town.
 */
export const campusTownValidator = z
  .object({
    town: z
      .string()
      .trim()
      .min(2, "Town must contain at least 2 characters")
      .max(120, "Town cannot exceed 120 characters"),
  })
  .strict();

/**
 * Optional county filter when retrieving towns.
 */
export const campusTownsQueryValidator = z
  .object({
    county: z
      .string()
      .trim()
      .min(2)
      .max(120)
      .optional(),
  })
  .strict();

/* =========================================================
   CAMPUS — STATUS MANAGEMENT
   ========================================================= */

/**
 * Activate/deactivate campus request.
 */
export const updateCampusStatusValidator = z
  .object({
    isActive: z.boolean({
      error: "isActive must be a boolean",
    }),
  })
  .strict();

/* =========================================================
   CAMPUS — BULK ID VALIDATION
   ========================================================= */

/**
 * Validate multiple campus IDs.
 *
 * Useful for future bulk admin operations.
 */
export const bulkCampusIdsValidator = z
  .object({
    campusIds: z
      .array(campusIdSchema)
      .min(1, "At least one campus ID is required")
      .max(100, "You cannot process more than 100 campuses at once")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate campus IDs are not allowed"
      ),
  })
  .strict();

/* =========================================================
   INFERRED TYPES
   ========================================================= */

export type CreateCampusInput = z.infer<
  typeof createCampusValidator
>;

export type UpdateCampusInput = z.infer<
  typeof updateCampusValidator
>;

export type CampusIdInput = z.infer<
  typeof campusIdValidator
>;

export type CampusSlugParam = z.infer<
  typeof campusSlugParamValidator
>;

export type ListCampusesQuery = z.infer<
  typeof listCampusesValidator
>;

export type SearchCampusesQuery = z.infer<
  typeof searchCampusesValidator
>;

export type CampusCountyInput = z.infer<
  typeof campusCountyValidator
>;

export type CampusTownInput = z.infer<
  typeof campusTownValidator
>;

export type UpdateCampusStatusInput = z.infer<
  typeof updateCampusStatusValidator
>;

export type BulkCampusIdsInput = z.infer<
  typeof bulkCampusIdsValidator
>;
