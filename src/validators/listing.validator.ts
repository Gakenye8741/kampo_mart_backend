// src/validators/listing.validator.ts

import { z } from "zod";

/* =========================================================
   SHARED CONSTANTS
   ========================================================= */

const MAX_LISTING_IMAGES = 10;
const MAX_PRICE_KES = 100_000_000;
const MAX_URL_LENGTH = 2048; // NEW — image URL length cap

const KENYAN_PHONE_REGEX = /^(?:254|\+254|0)?([17]\d{8})$/;

export const LISTING_STATUSES = [
    "draft",
    "pending",
    "active",
    "reserved",
    "sold",
    "expired",
    "removed",
] as const;

export const LISTING_CONDITIONS = [
    "new",
    "like_new",
    "good",
    "fair",
    "poor",
] as const;

export const LISTING_SORT_FIELDS = [
    "createdAt",
    "updatedAt",
    "priceKes",
    "viewCount",
    "favoriteCount",
    "title",
] as const;

/* =========================================================
   REUSABLE FIELD VALIDATORS
   ========================================================= */

const uuidField = (label: string) =>
    z
        .string({ error: `${label} is required` })
        .uuid(`${label} must be a valid UUID`);

const titleField = z
    .string({ error: "Listing title is required" })
    .trim()
    .min(3, "Listing title must be at least 3 characters long")
    .max(255, "Listing title cannot exceed 255 characters");

const descriptionField = z
    .string({ error: "Listing description is required" })
    .trim()
    .min(10, "Listing description must be at least 10 characters long")
    .max(5000, "Listing description cannot exceed 5000 characters");

const priceField = z
    .number({ error: "Price is required" })
    .int("Price must be a whole number in KES")
    .min(0, "Price cannot be negative")
    .max(
        MAX_PRICE_KES,
        `Price cannot exceed ${MAX_PRICE_KES.toLocaleString()} KES`
    );

const locationField = z
    .string()
    .trim()
    .max(255, "Location cannot exceed 255 characters");

const phoneField = z
    .string()
    .trim()
    .regex(KENYAN_PHONE_REGEX, "Invalid Kenyan phone number format");

const metadataField = z.record(z.string(), z.unknown(), {
    error: "Listing metadata must be an object",
});

const conditionField = z.enum(LISTING_CONDITIONS, {
    error: "Condition must be one of: new, like_new, good, fair, poor",
});

const statusField = z.enum(LISTING_STATUSES, {
    error:
        "Status must be one of: draft, pending, active, reserved, sold, expired, removed",
});

const imageUrlField = z
    .string({ error: "Image URL is required" })
    .trim()
    .url("Image URL must be a valid URL")
    .max(MAX_URL_LENGTH, `Image URL cannot exceed ${MAX_URL_LENGTH} characters`) // NEW
    .refine(
        (value) => /^https?:\/\//i.test(value),
        "Image URL must start with http:// or https://"
    );

/* ---------------------- Query-string helpers ---------------------- */

/**
 * Query strings arrive as text. `z.coerce.boolean()` treats "false"
 * as true, so booleans are parsed explicitly.
 */
const queryBoolean = z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((value) => value === true || value === "true");

/**
 * Accepts `?status=active,sold`, `?status=active&status=sold`
 * or a single value, and always returns an array.
 */
const queryEnumArray = <T extends readonly [string, ...string[]]>(
    values: T,
    message: string
) =>
    z.preprocess(
        (value) => {
            if (value === undefined || value === null || value === "") {
                return undefined;
            }

            const list = Array.isArray(value) ? value : [value];

            return list
                .flatMap((item) =>
                    typeof item === "string" ? item.split(",") : [item]
                )
                .map((item) => (typeof item === "string" ? item.trim() : item))
                .filter((item) => item !== "");
        },
        z.array(z.enum(values, { error: message })).optional()
    );

/* =========================================================
   IMAGES
   ========================================================= */

export const listingImageInputValidator = z
    .object({
        url: imageUrlField,
        sortOrder: z.number().int().min(0).optional(),
        isCover: z.boolean().optional(),
    })
    .strict();

const imagesArray = z
    .array(listingImageInputValidator)
    .max(
        MAX_LISTING_IMAGES,
        `A listing can have at most ${MAX_LISTING_IMAGES} images`
    );

export const addListingImagesValidator = z
    .object({
        images: imagesArray.min(1, "At least one image is required"),
    })
    .strict();

export const reorderListingImagesValidator = z
    .object({
        items: z
            .array(
                z
                    .object({
                        id: uuidField("Image ID"),
                        sortOrder: z
                            .number({ error: "Sort order is required" })
                            .int("Sort order must be a whole number")
                            .min(0, "Sort order cannot be negative"),
                    })
                    .strict()
            )
            .min(1, "No images provided for reordering")
            .max(MAX_LISTING_IMAGES, `At most ${MAX_LISTING_IMAGES} images`)
            .refine(
                (items) =>
                    new Set(items.map((item) => item.id)).size === items.length,
                "Duplicate image IDs are not allowed"
            ),
    })
    .strict();

/* =========================================================
   CREATE
   ========================================================= */

/**
 * Body for POST /listings
 *
 * sellerId is NOT accepted from the client. The controller sets it
 * from the authenticated user (req.user.id).
 * autoApprove is NOT accepted either; the server decides that.
 *
 * FIXED: `metadata` removed. It is an admin-only escape hatch.
 *        If seller-side structured data is needed, add a dedicated
 *        listing_attributes table rather than free-form JSON.
 */
export const createListingValidator = z
    .object({
        campusId: uuidField("Campus ID"),

        categoryId: z
            .string()
            .uuid("Category ID must be a valid UUID")
            .optional()
            .nullable(),

        title: titleField,
        description: descriptionField,
        priceKes: priceField,

        isNegotiable: z.boolean().optional(),
        condition: conditionField.optional().nullable(),

        location: locationField.optional().nullable(),
        contactPhone: phoneField.optional().nullable(),
        contactWhatsapp: phoneField.optional().nullable(),
        // metadata: REMOVED — admin-only field

        status: z
            .enum(["draft", "pending"], {
                error: "Status can only be draft or pending",
            })
            .optional(),

        images: imagesArray.optional().default([]),
    })
    .strict();

/* =========================================================
   UPDATE
   ========================================================= */

/**
 * Body for PATCH /listings/:id
 *
 * Protected fields (sellerId, campusId, status, counters, boosts)
 * are rejected by `.strict()`.
 *
 * FIXED: `metadata` removed (admin-only).
 */
export const updateListingValidator = z
    .object({
        title: titleField.optional(),
        description: descriptionField.optional(),
        priceKes: priceField.optional(),
        isNegotiable: z.boolean().optional(),
        condition: conditionField.optional().nullable(),
        categoryId: z
            .string()
            .uuid("Category ID must be a valid UUID")
            .optional()
            .nullable(),
        location: locationField.optional().nullable(),
        contactPhone: phoneField.optional().nullable(),
        contactWhatsapp: phoneField.optional().nullable(),
        // metadata: REMOVED — admin-only field
    })
    .strict()
    .refine(
        (data) => Object.keys(data).length > 0,
        "No listing information provided for update"
    );

/**
 * Body for PATCH /listings/:id/price
 */
export const updateListingPriceValidator = z
    .object({
        priceKes: priceField,
        isNegotiable: z.boolean().optional(),
    })
    .strict();

/* =========================================================
   STATUS & MODERATION
   ========================================================= */

/**
 * Body for PATCH /listings/:id/status
 *
 * autoApprove is not accepted from clients.
 */
export const changeListingStatusValidator = z
    .object({
        status: statusField,
        reason: z
            .string()
            .trim()
            .max(500, "Reason cannot exceed 500 characters")
            .optional(),
    })
    .strict();

/**
 * Body for POST /listings/:id/reject (admin)
 */
export const rejectListingValidator = z
    .object({
        reason: z
            .string({ error: "A reason is required to reject a listing" })
            .trim()
            .min(3, "Reason must be at least 3 characters long")
            .max(500, "Reason cannot exceed 500 characters"),
    })
    .strict();

/**
 * Body for POST /listings/approve-bulk (admin)
 */
export const approveListingsBulkValidator = z
    .object({
        ids: z
            .array(uuidField("Listing ID"), {
                error: "At least one listing ID is required",
            })
            .min(1, "At least one listing ID is required")
            .max(100, "You cannot approve more than 100 listings at once"),
    })
    .strict();

/**
 * Body for DELETE /listings/:id (optional reason, used for admin removals)
 */
export const deleteListingValidator = z
    .object({
        reason: z
            .string()
            .trim()
            .max(500, "Reason cannot exceed 500 characters")
            .optional(),
    })
    .strict();

/* =========================================================
   BOOSTS
   ========================================================= */

/**
 * Body for activating a boost (internal / payments module).
 */
export const activateListingBoostValidator = z
    .object({
        boostExpiresAt: z.coerce
            .date({ error: "A valid boost expiry date is required" })
            .refine(
                (date) => date.getTime() > Date.now(),
                "Boost expiry date must be in the future"
            ),
    })
    .strict();

/* =========================================================
   PARAMS
   ========================================================= */

export const listingIdParamValidator = z.object({
    id: uuidField("Listing ID"),
});

export const listingImageParamValidator = z.object({
    id: uuidField("Listing ID"),
    imageId: uuidField("Image ID"),
});

export const listingCampusParamValidator = z.object({
    campusId: uuidField("Campus ID"),
});

export const listingCategoryParamValidator = z.object({
    categoryId: uuidField("Category ID"),
});

export const listingSellerParamValidator = z.object({
    sellerId: uuidField("Seller ID"),
});

/* =========================================================
   QUERIES (LIST / SEARCH / FILTER)
   ========================================================= */

const paginationQuery = {
    page: z.coerce
        .number()
        .int("Page must be a whole number")
        .min(1, "Page must be at least 1")
        .optional(),

    limit: z.coerce
        .number()
        .int("Limit must be a whole number")
        .min(1, "Limit must be at least 1")
        .max(100, "Limit cannot exceed 100")
        .optional(),
};

const sortQuery = {
    sortBy: z.enum(LISTING_SORT_FIELDS).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
};

/**
 * Public filters (marketplace feed, category / campus pages).
 *
 * status, publicOnly and includeDeleted are not accepted:
 * the service forces them.
 */
export const publicListingsQueryValidator = z
    .object({
        search: z.string().trim().max(100).optional(),
        campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
        categoryId: z
            .string()
            .uuid("Category ID must be a valid UUID")
            .optional(),
        includeSubcategories: queryBoolean.optional(),

        condition: queryEnumArray(
            LISTING_CONDITIONS,
            "Condition must be one of: new, like_new, good, fair, poor"
        ),

        minPriceKes: z.coerce.number().int().min(0).optional(),
        maxPriceKes: z.coerce.number().int().min(0).optional(),
        isNegotiable: queryBoolean.optional(),
        isBoosted: queryBoolean.optional(),
        boostedFirst: queryBoolean.optional(),

        location: z.string().trim().max(255).optional(),
        createdAfter: z.coerce.date().optional(),

        ...paginationQuery,
        ...sortQuery,
    })
    .refine(
        (data) =>
            data.minPriceKes === undefined ||
            data.maxPriceKes === undefined ||
            data.minPriceKes <= data.maxPriceKes,
        {
            message: "Minimum price cannot be greater than maximum price",
            path: ["minPriceKes"],
        }
    );

/**
 * Seller dashboard ("My listings"): same filters plus status.
 */
export const myListingsQueryValidator = z
    .object({
        search: z.string().trim().max(100).optional(),
        campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
        categoryId: z
            .string()
            .uuid("Category ID must be a valid UUID")
            .optional(),
        includeSubcategories: queryBoolean.optional(),

        status: queryEnumArray(
            LISTING_STATUSES,
            "Status must be one of: draft, pending, active, reserved, sold, expired, removed"
        ),
        condition: queryEnumArray(
            LISTING_CONDITIONS,
            "Condition must be one of: new, like_new, good, fair, poor"
        ),

        minPriceKes: z.coerce.number().int().min(0).optional(),
        maxPriceKes: z.coerce.number().int().min(0).optional(),
        isNegotiable: queryBoolean.optional(),
        isBoosted: queryBoolean.optional(),

        location: z.string().trim().max(255).optional(),
        createdAfter: z.coerce.date().optional(),

        ...paginationQuery,
        ...sortQuery,
    })
    .refine(
        (data) =>
            data.minPriceKes === undefined ||
            data.maxPriceKes === undefined ||
            data.minPriceKes <= data.maxPriceKes,
        {
            message: "Minimum price cannot be greater than maximum price",
            path: ["minPriceKes"],
        }
    );

/**
 * Admin listing query: every filter, including sellerId and
 * includeDeleted.
 */
export const adminListingsQueryValidator = z
    .object({
        search: z.string().trim().max(100).optional(),
        campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
        categoryId: z
            .string()
            .uuid("Category ID must be a valid UUID")
            .optional(),
        includeSubcategories: queryBoolean.optional(),
        sellerId: z.string().uuid("Seller ID must be a valid UUID").optional(),

        status: queryEnumArray(
            LISTING_STATUSES,
            "Status must be one of: draft, pending, active, reserved, sold, expired, removed"
        ),
        condition: queryEnumArray(
            LISTING_CONDITIONS,
            "Condition must be one of: new, like_new, good, fair, poor"
        ),

        minPriceKes: z.coerce.number().int().min(0).optional(),
        maxPriceKes: z.coerce.number().int().min(0).optional(),
        isNegotiable: queryBoolean.optional(),
        isBoosted: queryBoolean.optional(),
        boostedFirst: queryBoolean.optional(),

        location: z.string().trim().max(255).optional(),
        createdAfter: z.coerce.date().optional(),
        includeDeleted: queryBoolean.optional(),

        ...paginationQuery,
        ...sortQuery,
    })
    .refine(
        (data) =>
            data.minPriceKes === undefined ||
            data.maxPriceKes === undefined ||
            data.minPriceKes <= data.maxPriceKes,
        {
            message: "Minimum price cannot be greater than maximum price",
            path: ["minPriceKes"],
        }
    );

/**
 * GET /listings/search?search=...
 */
export const searchListingsQueryValidator = publicListingsQueryValidator.and(
    z.object({
        search: z
            .string({ error: "Search term is required" })
            .trim()
            .min(1, "Search term is required")
            .max(100, "Search term cannot exceed 100 characters"),
    })
);

/**
 * Pending queue (admin).
 */
export const pendingListingsQueryValidator = z.object({
    campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
    categoryId: z.string().uuid("Category ID must be a valid UUID").optional(),
    search: z.string().trim().max(100).optional(),
    ...paginationQuery,
});

/**
 * Featured / latest / popular carousels.
 */
export const listingCarouselQueryValidator = z.object({
    campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
    limit: z.coerce
        .number()
        .int("Limit must be a whole number")
        .min(1, "Limit must be at least 1")
        .max(50, "Limit cannot exceed 50")
        .optional(),
});

/**
 * GET /listings/:id/related
 */
export const relatedListingsQueryValidator = z.object({
    limit: z.coerce
        .number()
        .int("Limit must be a whole number")
        .min(1, "Limit must be at least 1")
        .max(24, "Limit cannot exceed 24")
        .optional(),
});

/**
 * GET /listings/by-ids?ids=a,b,c  (saved items)
 */
export const listingsByIdsQueryValidator = z.object({
    ids: z.preprocess(
        (value) =>
            typeof value === "string"
                ? value
                      .split(",")
                      .map((id) => id.trim())
                      .filter(Boolean)
                : value,
        z
            .array(z.string().uuid("Each listing ID must be a valid UUID"))
            .min(1, "At least one listing ID is required")
            .max(100, "You cannot request more than 100 listings at once")
    ),
});

/**
 * Price range for filter sliders.
 */
export const listingPriceRangeQueryValidator = z.object({
    campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
    categoryId: z.string().uuid("Category ID must be a valid UUID").optional(),
    includeSubcategories: queryBoolean.optional(),
});

/**
 * Stats and counts per category (optionally per campus).
 */
export const listingStatsQueryValidator = z.object({
    campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
});

/* =========================================================
   TYPE EXPORTS
   ========================================================= */

export type TListingImageInput = z.infer<typeof listingImageInputValidator>;
export type TAddListingImages = z.infer<typeof addListingImagesValidator>;
export type TReorderListingImages = z.infer<
    typeof reorderListingImagesValidator
>;

export type TCreateListing = z.infer<typeof createListingValidator>;
export type TUpdateListing = z.infer<typeof updateListingValidator>;
export type TUpdateListingPrice = z.infer<typeof updateListingPriceValidator>;

export type TChangeListingStatus = z.infer<typeof changeListingStatusValidator>;
export type TRejectListing = z.infer<typeof rejectListingValidator>;
export type TApproveListingsBulk = z.infer<typeof approveListingsBulkValidator>;
export type TDeleteListing = z.infer<typeof deleteListingValidator>;
export type TActivateListingBoost = z.infer<
    typeof activateListingBoostValidator
>;

export type TPublicListingsQuery = z.infer<typeof publicListingsQueryValidator>;
export type TMyListingsQuery = z.infer<typeof myListingsQueryValidator>;
export type TAdminListingsQuery = z.infer<typeof adminListingsQueryValidator>;
export type TSearchListingsQuery = z.infer<typeof searchListingsQueryValidator>;
export type TPendingListingsQuery = z.infer<
    typeof pendingListingsQueryValidator
>;
export type TListingCarouselQuery = z.infer<
    typeof listingCarouselQueryValidator
>;
export type TRelatedListingsQuery = z.infer<
    typeof relatedListingsQueryValidator
>;
export type TListingsByIdsQuery = z.infer<typeof listingsByIdsQueryValidator>;
export type TListingPriceRangeQuery = z.infer<
    typeof listingPriceRangeQueryValidator
>;