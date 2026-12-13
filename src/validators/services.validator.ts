// services.validator.ts
import { z } from "zod";
import { serviceStatusEnum } from "../drizzle/schema";
import { categoryIdSchema } from "./categories.validator";

/* =========================================================
   REUSABLE VALIDATION HELPERS
   ========================================================= */

export const serviceProviderIdSchema = z
  .string()
  .uuid("Invalid service provider ID");

export const serviceIdSchema = z.string().uuid("Invalid service ID");

export const serviceImageIdSchema = z.string().uuid("Invalid image ID");

export const campusIdSchema = z.string().uuid("Invalid campus ID");

/**
 * Service / provider status.
 * Mirrors the `service_status` pgEnum (shared by both tables):
 * draft, pending, active, suspended, removed.
 */
export const serviceStatusSchema = z.enum(serviceStatusEnum.enumValues, {
  error: "Invalid status",
});

/** Statuses an owner may REQUEST when creating (service enforces the rest). */
const createStatusSchema = z.enum(["draft", "pending"], {
  error: "Status must be either draft or pending",
});

/* ---------------------- Text fields ---------------------- */

const providerNameSchema = z
  .string()
  .trim()
  .min(2, "Provider name must contain at least 2 characters")
  .max(255, "Provider name cannot exceed 255 characters");

const providerDescriptionSchema = z
  .string()
  .trim()
  .max(5000, "Description cannot exceed 5000 characters")
  .nullable()
  .optional();

const addressSchema = z
  .string()
  .trim()
  .max(500, "Address cannot exceed 500 characters")
  .nullable()
  .optional();

const serviceTitleSchema = z
  .string()
  .trim()
  .min(3, "Service title must contain at least 3 characters")
  .max(255, "Service title cannot exceed 255 characters");

const serviceDescriptionSchema = z
  .string()
  .trim()
  .min(10, "Service description must contain at least 10 characters")
  .max(5000, "Service description cannot exceed 5000 characters");

const pricingUnitSchema = z
  .string()
  .trim()
  .max(60, "Pricing unit cannot exceed 60 characters")
  .nullable()
  .optional();

const providerSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, "Slug must contain at least 2 characters")
  .max(255, "Slug cannot exceed 255 characters")
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers and hyphens only"
  );

const moderationReasonSchema = z
  .string()
  .trim()
  .min(3, "Please provide at least 3 characters explaining the reason")
  .max(500, "Reason cannot exceed 500 characters");

/* ---------------------- Contact fields ---------------------- */

/**
 * Accepts the formats the service layer normalises to 254XXXXXXXXX:
 * 07XXXXXXXX, 01XXXXXXXX, +2547XXXXXXXX, 2547XXXXXXXX, 7XXXXXXXX
 * (spaces and dashes are allowed).
 */
const kenyanPhoneSchema = z
  .string()
  .trim()
  .refine(
    (value) => /^(?:\+254|254|0)?[17]\d{8}$/.test(value.replace(/[\s-]/g, "")),
    "Please provide a valid Kenyan phone number"
  )
  .nullable()
  .optional();

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(255, "Email cannot exceed 255 characters")
  .email("Please provide a valid email address")
  .nullable()
  .optional();

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const imageUrlSchema = z
  .string()
  .trim()
  .refine(isHttpUrl, "Please provide a valid http(s) URL");

const optionalImageUrlSchema = imageUrlSchema.nullable().optional();

/* ---------------------- Coordinates ---------------------- */

const latitudeSchema = z
  .number({ error: "Latitude must be a number" })
  .min(-90, "Latitude must be between -90 and 90")
  .max(90, "Latitude must be between -90 and 90")
  .nullable()
  .optional();

const longitudeSchema = z
  .number({ error: "Longitude must be a number" })
  .min(-180, "Longitude must be between -180 and 180")
  .max(180, "Longitude must be between -180 and 180")
  .nullable()
  .optional();

/**
 * Latitude and longitude must be supplied together
 * (both numbers, both null to clear, or both omitted).
 */
const coordinatesAreConsistent = (data: {
  latitude?: number | null;
  longitude?: number | null;
}): boolean => {
  const latMissing = data.latitude === undefined;
  const lngMissing = data.longitude === undefined;

  if (latMissing && lngMissing) return true;
  if (latMissing !== lngMissing) return false;

  return (data.latitude === null) === (data.longitude === null);
};

const COORDINATES_MESSAGE = {
  message: "Latitude and longitude must be supplied together",
  path: ["latitude"],
};

/* ---------------------- Prices ---------------------- */

const MAX_PRICE_KES = 100_000_000;

const priceSchema = z
  .number({ error: "Price must be a number" })
  .int("Price must be a whole number in KES")
  .min(0, "Price cannot be negative")
  .max(MAX_PRICE_KES, `Price cannot exceed ${MAX_PRICE_KES.toLocaleString()} KES`)
  .nullable()
  .optional();

const priceRangeIsValid = (data: {
  priceMinKes?: number | null;
  priceMaxKes?: number | null;
}): boolean => {
  if (
    data.priceMinKes != null &&
    data.priceMaxKes != null &&
    data.priceMinKes > data.priceMaxKes
  ) {
    return false;
  }
  return true;
};

const PRICE_RANGE_MESSAGE = {
  message: "Minimum price cannot be greater than maximum price",
  path: ["priceMinKes"],
};

/* ---------------------- Images ---------------------- */

const MAX_SERVICE_IMAGES = 10;

const serviceImageInputSchema = z
  .object({
    url: imageUrlSchema,
    sortOrder: z.number().int().min(0).max(1000).optional(),
    isCover: z.boolean().optional(),
  })
  .strict();

const serviceImagesArraySchema = z
  .array(serviceImageInputSchema)
  .max(MAX_SERVICE_IMAGES, `A service can have at most ${MAX_SERVICE_IMAGES} images`)
  .refine(
    (images) => images.filter((image) => image.isCover).length <= 1,
    "Only one image can be the cover image"
  );

/* ---------------------- Query helpers ---------------------- */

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

const sortOrderSchema = z.enum(["asc", "desc"]);

const booleanQuerySchema = z
  .union([z.boolean(), z.enum(["true", "false"])])
  .transform((v) => v === true || v === "true");

const searchQuerySchema = z.string().trim().min(1).max(120);

/**
 * Accepts `?status=active`, `?status=active,pending`
 * or `?status=active&status=pending` and always returns an array.
 */
const statusListQuerySchema = z.preprocess(
  (value) =>
    typeof value === "string"
      ? value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : value,
  z.array(serviceStatusSchema).min(1).max(5)
);

const coerceNumber = (label: string) =>
  z.coerce.number({ error: `${label} must be a number` });

const priceQuerySchema = (label: string) =>
  coerceNumber(label)
    .int(`${label} must be a whole number`)
    .min(0, `${label} cannot be negative`)
    .max(MAX_PRICE_KES);

const ratingQuerySchema = (label: string) =>
  coerceNumber(label).min(0, `${label} cannot be negative`).max(5, `${label} cannot exceed 5`);

const limitQuerySchema = z.coerce
  .number()
  .int()
  .min(1, "Limit must be at least 1")
  .max(50, "Limit cannot exceed 50")
  .default(12);

/* =========================================================
   PROVIDER — CREATE
   ========================================================= */

/**
 * Creates a provider profile.
 *
 * - ownerId is NEVER accepted from the client; the controller sets
 *   it from the authenticated user.
 * - slug, status (beyond draft/pending), isVerified, ratings and
 *   counters are server-controlled.
 * - campusId is required (non-admin owners must use their own campus;
 *   the service enforces that).
 */
export const createServiceProviderValidator = z
  .object({
    campusId: campusIdSchema,
    name: providerNameSchema,
    categoryId: categoryIdSchema.nullable().optional(),
    description: providerDescriptionSchema,
    phone: kenyanPhoneSchema,
    whatsapp: kenyanPhoneSchema,
    email: emailSchema,
    logoUrl: optionalImageUrlSchema,
    coverUrl: optionalImageUrlSchema,
    address: addressSchema,
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    status: createStatusSchema.optional(),
  })
  .strict()
  .refine(coordinatesAreConsistent, COORDINATES_MESSAGE);

/* =========================================================
   PROVIDER — UPDATE
   ========================================================= */

export const updateServiceProviderValidator = z
  .object({
    name: providerNameSchema.optional(),
    categoryId: categoryIdSchema.nullable().optional(),
    description: providerDescriptionSchema,
    phone: kenyanPhoneSchema,
    whatsapp: kenyanPhoneSchema,
    email: emailSchema,
    logoUrl: optionalImageUrlSchema,
    coverUrl: optionalImageUrlSchema,
    address: addressSchema,
    latitude: latitudeSchema,
    longitude: longitudeSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  })
  .refine(coordinatesAreConsistent, COORDINATES_MESSAGE);

/* =========================================================
   PROVIDER — PARAM VALIDATION
   ========================================================= */

export const serviceProviderIdValidator = z
  .object({ id: serviceProviderIdSchema })
  .strict();

export const serviceProviderSlugParamValidator = z
  .object({ slug: providerSlugSchema })
  .strict();

/* =========================================================
   PROVIDER — LIST / QUERY
   ========================================================= */

const providerSortBySchema = z.enum([
  "createdAt",
  "updatedAt",
  "name",
  "ratingAvg",
  "ratingCount",
  "viewCount",
  "distance",
]);

/** Shared by the public and the full provider list validators. */
const providerListBaseShape = {
  search: searchQuerySchema.optional(),
  campusId: campusIdSchema.optional(),
  categoryId: categoryIdSchema.optional(),
  includeSubcategories: booleanQuerySchema.optional(),
  isVerified: booleanQuerySchema.optional(),
  minRating: ratingQuerySchema("Minimum rating").optional(),
  nearLatitude: coerceNumber("Latitude").min(-90).max(90).optional(),
  nearLongitude: coerceNumber("Longitude").min(-180).max(180).optional(),
  radiusKm: coerceNumber("Radius")
    .gt(0, "Radius must be greater than 0")
    .max(500, "Radius cannot exceed 500 km")
    .optional(),
  verifiedFirst: booleanQuerySchema.optional(),
  page: paginationSchema.shape.page,
  limit: paginationSchema.shape.limit,
  sortBy: providerSortBySchema.default("createdAt"),
  sortOrder: sortOrderSchema.optional(),
};

type ProviderGeoQuery = {
  nearLatitude?: number;
  nearLongitude?: number;
  radiusKm?: number;
  sortBy?: string;
};

const providerGeoIsValid = (data: ProviderGeoQuery): boolean => {
  const supplied = [data.nearLatitude, data.nearLongitude, data.radiusKm].filter(
    (value) => value !== undefined
  ).length;

  return supplied === 0 || supplied === 3;
};

const PROVIDER_GEO_MESSAGE = {
  message: "nearLatitude, nearLongitude and radiusKm must be supplied together",
  path: ["radiusKm"],
};

const providerDistanceSortIsValid = (data: ProviderGeoQuery): boolean => {
  return (
    data.sortBy !== "distance" ||
    (data.nearLatitude !== undefined && data.nearLongitude !== undefined)
  );
};

const PROVIDER_DISTANCE_MESSAGE = {
  message: "Sorting by distance requires nearLatitude and nearLongitude",
  path: ["sortBy"],
};

/**
 * Public provider directory (active providers only).
 * status / ownerId / includeDeleted are not accepted.
 */
export const listPublicServiceProvidersValidator = z
  .object(providerListBaseShape)
  .strict()
  .refine(providerGeoIsValid, PROVIDER_GEO_MESSAGE)
  .refine(providerDistanceSortIsValid, PROVIDER_DISTANCE_MESSAGE);

/**
 * Full provider list (admin dashboards and "My providers").
 * The controller must restrict ownerId / includeDeleted / status
 * for non-admin callers.
 */
export const listServiceProvidersValidator = z
  .object({
    ...providerListBaseShape,
    ownerId: z.string().uuid("Invalid owner ID").optional(),
    status: statusListQuerySchema.optional(),
    includeDeleted: booleanQuerySchema.optional(),
  })
  .strict()
  .refine(providerGeoIsValid, PROVIDER_GEO_MESSAGE)
  .refine(providerDistanceSortIsValid, PROVIDER_DISTANCE_MESSAGE);

/**
 * Search the public directory.
 */
export const searchServiceProvidersValidator = z
  .object({
    ...providerListBaseShape,
    search: z
      .string()
      .trim()
      .min(2, "Search must contain at least 2 characters")
      .max(120, "Search cannot exceed 120 characters"),
  })
  .strict()
  .refine(providerGeoIsValid, PROVIDER_GEO_MESSAGE)
  .refine(providerDistanceSortIsValid, PROVIDER_DISTANCE_MESSAGE);

/**
 * "Featured" / "Latest" carousels.
 */
export const featuredServiceProvidersQueryValidator = z
  .object({
    campusId: campusIdSchema.optional(),
    limit: limitQuerySchema,
    minRatingCount: z.coerce.number().int().min(0).max(1000).default(3),
  })
  .strict();

export const latestServiceProvidersQueryValidator = z
  .object({
    campusId: campusIdSchema.optional(),
    limit: limitQuerySchema,
  })
  .strict();

/* =========================================================
   PROVIDER — STATUS MANAGEMENT
   ========================================================= */

/**
 * Generic status change (owner transitions are enforced by the
 * service layer; admins may use any status).
 */
export const changeServiceStatusValidator = z
  .object({
    status: serviceStatusSchema,
    reason: moderationReasonSchema.optional(),
    autoApprove: z.boolean().optional(),
  })
  .strict();

/** Owner submits a draft for review. */
export const submitForReviewValidator = z
  .object({ autoApprove: z.boolean().optional() })
  .strict();

/** Admin rejects a pending item. A reason is required. */
export const rejectServiceValidator = z
  .object({ reason: moderationReasonSchema })
  .strict();

/** Admin suspends an active item. A reason is required. */
export const suspendServiceValidator = z
  .object({ reason: moderationReasonSchema })
  .strict();

/** Admin removes the verified badge. Reason is optional. */
export const unverifyServiceProviderValidator = z
  .object({ reason: moderationReasonSchema.optional() })
  .strict();

/** Soft delete (owner or admin). Reason is optional. */
export const deleteServiceValidator = z
  .object({ reason: moderationReasonSchema.optional() })
  .strict();

/* =========================================================
   SERVICE — CREATE
   ========================================================= */

/**
 * Creates a service under a provider.
 *
 * - campusId is NOT accepted: it is inherited from the provider.
 * - isActive / status (beyond draft/pending) are server-controlled.
 * - Images are optional here; they can also be added later.
 */
export const createServiceValidator = z
  .object({
    providerId: serviceProviderIdSchema,
    title: serviceTitleSchema,
    description: serviceDescriptionSchema,
    categoryId: categoryIdSchema.nullable().optional(),
    priceMinKes: priceSchema,
    priceMaxKes: priceSchema,
    pricingUnit: pricingUnitSchema,
    status: createStatusSchema.optional(),
    images: serviceImagesArraySchema.optional().default([]),
  })
  .strict()
  .refine(priceRangeIsValid, PRICE_RANGE_MESSAGE);

/* =========================================================
   SERVICE — UPDATE
   ========================================================= */

/**
 * NOTE: when only ONE price bound is sent, the service layer
 * merges it with the stored value and re-validates the range.
 */
export const updateServiceValidator = z
  .object({
    title: serviceTitleSchema.optional(),
    description: serviceDescriptionSchema.optional(),
    categoryId: categoryIdSchema.nullable().optional(),
    priceMinKes: priceSchema,
    priceMaxKes: priceSchema,
    pricingUnit: pricingUnitSchema,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update",
  })
  .refine(priceRangeIsValid, PRICE_RANGE_MESSAGE);

/**
 * Quick "change my rates" action.
 * Both bounds must be sent (null = "contact for a quote").
 */
export const updateServicePriceValidator = z
  .object({
    priceMinKes: priceSchema.refine((v) => v !== undefined, "priceMinKes is required"),
    priceMaxKes: priceSchema.refine((v) => v !== undefined, "priceMaxKes is required"),
    pricingUnit: pricingUnitSchema,
  })
  .strict()
  .refine(priceRangeIsValid, PRICE_RANGE_MESSAGE);

/**
 * Owner toggles availability without changing moderation status.
 */
export const setServiceAvailabilityValidator = z
  .object({
    isActive: z.boolean({ error: "isActive must be a boolean" }),
  })
  .strict();

/* =========================================================
   SERVICE — PARAM VALIDATION
   ========================================================= */

export const serviceIdValidator = z
  .object({ id: serviceIdSchema })
  .strict();

export const serviceImageParamsValidator = z
  .object({
    id: serviceIdSchema,
    imageId: serviceImageIdSchema,
  })
  .strict();

/* =========================================================
   SERVICE — LIST / QUERY
   ========================================================= */

const serviceSortBySchema = z.enum([
  "createdAt",
  "updatedAt",
  "priceMinKes",
  "title",
  "providerRating",
]);

const serviceListBaseShape = {
  search: searchQuerySchema.optional(),
  campusId: campusIdSchema.optional(),
  categoryId: categoryIdSchema.optional(),
  includeSubcategories: booleanQuerySchema.optional(),
  providerId: serviceProviderIdSchema.optional(),
  minPriceKes: priceQuerySchema("Minimum price").optional(),
  maxPriceKes: priceQuerySchema("Maximum price").optional(),
  includeUnpriced: booleanQuerySchema.optional(),
  pricingUnit: z.string().trim().min(1).max(60).optional(),
  providerVerified: booleanQuerySchema.optional(),
  minProviderRating: ratingQuerySchema("Minimum provider rating").optional(),
  createdAfter: z.coerce.date({ error: "Invalid date" }).optional(),
  excludeId: serviceIdSchema.optional(),
  page: paginationSchema.shape.page,
  limit: paginationSchema.shape.limit,
  sortBy: serviceSortBySchema.default("createdAt"),
  sortOrder: sortOrderSchema.optional(),
};

const queryPriceRangeIsValid = (data: {
  minPriceKes?: number;
  maxPriceKes?: number;
}): boolean => {
  return (
    data.minPriceKes === undefined ||
    data.maxPriceKes === undefined ||
    data.minPriceKes <= data.maxPriceKes
  );
};

const QUERY_PRICE_RANGE_MESSAGE = {
  message: "Minimum price cannot be greater than maximum price",
  path: ["minPriceKes"],
};

/**
 * Public services feed (publicly visible services only).
 * status / isActive / ownerId / includeRemoved are not accepted.
 */
export const listPublicServicesValidator = z
  .object(serviceListBaseShape)
  .strict()
  .refine(queryPriceRangeIsValid, QUERY_PRICE_RANGE_MESSAGE);

/**
 * Full service list (admin dashboards and "My services").
 * The controller must restrict ownerId / includeRemoved / status
 * for non-admin callers.
 */
export const listServicesValidator = z
  .object({
    ...serviceListBaseShape,
    ownerId: z.string().uuid("Invalid owner ID").optional(),
    status: statusListQuerySchema.optional(),
    isActive: booleanQuerySchema.optional(),
    includeRemoved: booleanQuerySchema.optional(),
  })
  .strict()
  .refine(queryPriceRangeIsValid, QUERY_PRICE_RANGE_MESSAGE);

/**
 * Search the public services feed.
 */
export const searchServicesValidator = z
  .object({
    ...serviceListBaseShape,
    search: z
      .string()
      .trim()
      .min(2, "Search must contain at least 2 characters")
      .max(120, "Search cannot exceed 120 characters"),
  })
  .strict()
  .refine(queryPriceRangeIsValid, QUERY_PRICE_RANGE_MESSAGE);

/**
 * "Latest" / "Top rated" carousels.
 */
export const serviceCarouselQueryValidator = z
  .object({
    campusId: campusIdSchema.optional(),
    limit: limitQuerySchema,
  })
  .strict();

/**
 * "Related services" row.
 */
export const relatedServicesQueryValidator = z
  .object({
    limit: z.coerce.number().int().min(1).max(24).default(8),
  })
  .strict();

/* =========================================================
   SERVICE — IMAGES
   ========================================================= */

/**
 * Adds images to an existing service.
 */
export const addServiceImagesValidator = z
  .object({
    images: serviceImagesArraySchema.refine(
      (images) => images.length > 0,
      "At least one image is required"
    ),
  })
  .strict();

/**
 * Reorders a service's images.
 */
export const reorderServiceImagesValidator = z
  .object({
    items: z
      .array(
        z
          .object({
            id: serviceImageIdSchema,
            sortOrder: z
              .number({ error: "Sort order must be a number" })
              .int("Sort order must be an integer")
              .min(0, "Sort order cannot be negative")
              .max(1000, "Sort order cannot exceed 1000"),
          })
          .strict()
      )
      .min(1, "At least one image is required")
      .max(MAX_SERVICE_IMAGES, `A service can have at most ${MAX_SERVICE_IMAGES} images`)
      .refine(
        (items) => new Set(items.map((item) => item.id)).size === items.length,
        "Duplicate image IDs are not allowed"
      ),
  })
  .strict();

/* =========================================================
   BULK
   ========================================================= */

export const bulkServiceProviderIdsValidator = z
  .object({
    providerIds: z
      .array(serviceProviderIdSchema)
      .min(1, "At least one provider ID is required")
      .max(100, "You cannot approve more than 100 providers at once")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate provider IDs are not allowed"
      ),
  })
  .strict();

export const bulkServiceIdsValidator = z
  .object({
    serviceIds: z
      .array(serviceIdSchema)
      .min(1, "At least one service ID is required")
      .max(100, "You cannot approve more than 100 services at once")
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Duplicate service IDs are not allowed"
      ),
  })
  .strict();

/* =========================================================
   STATS / COUNTS / FILTER HELPERS
   ========================================================= */

/** Dashboard statistics, optionally restricted to one campus. */
export const serviceStatsQueryValidator = z
  .object({ campusId: campusIdSchema.optional() })
  .strict();

/** Price slider bounds. */
export const servicePriceRangeQueryValidator = z
  .object({
    campusId: campusIdSchema.optional(),
    categoryId: categoryIdSchema.optional(),
    includeSubcategories: booleanQuerySchema.optional(),
  })
  .strict();

/** "Haircuts (24)" counts per category. */
export const serviceCategoryCountsQueryValidator = z
  .object({ campusId: campusIdSchema.optional() })
  .strict();

/** Campus path param for campus-scoped listings. */
export const serviceCampusParamValidator = z
  .object({ campusId: campusIdSchema })
  .strict();

/** Category path param for category-scoped listings. */
export const serviceCategoryParamValidator = z
  .object({ categoryId: categoryIdSchema })
  .strict();

/* =========================================================
   INFERRED TYPES
   ========================================================= */

/* ---- Providers ---- */
export type CreateServiceProviderInput = z.infer<typeof createServiceProviderValidator>;
export type UpdateServiceProviderInput = z.infer<typeof updateServiceProviderValidator>;
export type ServiceProviderIdInput = z.infer<typeof serviceProviderIdValidator>;
export type ServiceProviderSlugParam = z.infer<typeof serviceProviderSlugParamValidator>;
export type ListPublicServiceProvidersQuery = z.infer<typeof listPublicServiceProvidersValidator>;
export type ListServiceProvidersQuery = z.infer<typeof listServiceProvidersValidator>;
export type SearchServiceProvidersQuery = z.infer<typeof searchServiceProvidersValidator>;
export type FeaturedServiceProvidersQuery = z.infer<typeof featuredServiceProvidersQueryValidator>;
export type LatestServiceProvidersQuery = z.infer<typeof latestServiceProvidersQueryValidator>;
export type BulkServiceProviderIdsInput = z.infer<typeof bulkServiceProviderIdsValidator>;

/* ---- Status / moderation ---- */
export type ChangeServiceStatusInput = z.infer<typeof changeServiceStatusValidator>;
export type SubmitForReviewInput = z.infer<typeof submitForReviewValidator>;
export type RejectServiceInput = z.infer<typeof rejectServiceValidator>;
export type SuspendServiceInput = z.infer<typeof suspendServiceValidator>;
export type UnverifyServiceProviderInput = z.infer<typeof unverifyServiceProviderValidator>;
export type DeleteServiceInput = z.infer<typeof deleteServiceValidator>;

/* ---- Services ---- */
export type CreateServiceInput = z.infer<typeof createServiceValidator>;
export type UpdateServiceInput = z.infer<typeof updateServiceValidator>;
export type UpdateServicePriceInput = z.infer<typeof updateServicePriceValidator>;
export type SetServiceAvailabilityInput = z.infer<typeof setServiceAvailabilityValidator>;
export type ServiceIdInput = z.infer<typeof serviceIdValidator>;
export type ServiceImageParams = z.infer<typeof serviceImageParamsValidator>;
export type ListPublicServicesQuery = z.infer<typeof listPublicServicesValidator>;
export type ListServicesQuery = z.infer<typeof listServicesValidator>;
export type SearchServicesQuery = z.infer<typeof searchServicesValidator>;
export type ServiceCarouselQuery = z.infer<typeof serviceCarouselQueryValidator>;
export type RelatedServicesQuery = z.infer<typeof relatedServicesQueryValidator>;
export type BulkServiceIdsInput = z.infer<typeof bulkServiceIdsValidator>;

/* ---- Images ---- */
export type ServiceImageInputSchema = z.infer<typeof serviceImageInputSchema>;
export type AddServiceImagesInput = z.infer<typeof addServiceImagesValidator>;
export type ReorderServiceImagesInput = z.infer<typeof reorderServiceImagesValidator>;

/* ---- Stats / filters ---- */
export type ServiceStatsQuery = z.infer<typeof serviceStatsQueryValidator>;
export type ServicePriceRangeQuery = z.infer<typeof servicePriceRangeQueryValidator>;
export type ServiceCategoryCountsQuery = z.infer<typeof serviceCategoryCountsQueryValidator>;