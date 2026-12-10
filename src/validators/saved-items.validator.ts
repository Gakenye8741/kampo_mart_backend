// src/validators/saved-items.validator.ts

import { z } from "zod";

/* =========================================================
   BASE VALIDATORS
   ========================================================= */

export const savedItemTypeValidator = z.enum(
    ["listing", "service", "hostel", "project", "event", "brand_deal"],
    { error: "Item type must be one of: listing, service, hostel, project, event, brand_deal" }
);

export const savedItemIdValidator = z
    .string({ error: "Item ID is required" })
    .trim()
    .uuid("Item ID must be a valid UUID");

/* =========================================================
   SAVE / TOGGLE (BODY)
   ========================================================= */

// POST /saved
export const saveItemValidator = z
    .object({
        itemType: savedItemTypeValidator.default("listing"),

        itemId: savedItemIdValidator,
    })
    .strict();

// POST /saved/toggle
export const toggleSavedItemValidator = saveItemValidator;

/* =========================================================
   UNSAVE (PARAMS)
   ========================================================= */

// DELETE /saved/:itemType/:itemId
export const unsaveItemParamsValidator = z.object({
    itemType: savedItemTypeValidator,

    itemId: savedItemIdValidator,
});

// DELETE /saved/:id  (the saved_items row ID, used on the favorites screen)
export const savedItemIdParamValidator = z.object({
    id: z
        .string({ error: "Saved item ID is required" })
        .trim()
        .uuid("Saved item ID must be a valid UUID"),
});

/* =========================================================
   LIST (QUERY)
   ========================================================= */

// GET /saved
export const listSavedItemsQueryValidator = z.object({
    itemType: savedItemTypeValidator.optional(),

    page: z.coerce
        .number({ error: "Page must be a number" })
        .int("Page must be a whole number")
        .min(1, "Page must be at least 1")
        .default(1),

    limit: z.coerce
        .number({ error: "Limit must be a number" })
        .int("Limit must be a whole number")
        .min(1, "Limit must be at least 1")
        .max(50, "Limit cannot exceed 50")
        .default(20),

    sortOrder: z
        .enum(["asc", "desc"], { error: "Sort order must be asc or desc" })
        .default("desc"),
});

/* =========================================================
   BULK STATUS (BODY)
   ========================================================= */

// POST /saved/status  (which items in this feed are already saved?)
export const savedStatusValidator = z
    .object({
        itemType: savedItemTypeValidator.default("listing"),

        ids: z
            .array(savedItemIdValidator, { error: "ids must be a list of item IDs" })
            .min(1, "At least one item ID is required")
            .max(100, "You cannot check more than 100 items at once"),
    })
    .strict();

/* =========================================================
   CLEAR (QUERY)
   ========================================================= */

// DELETE /saved  (optionally ?itemType=listing)
export const clearSavedItemsQueryValidator = z.object({
    itemType: savedItemTypeValidator.optional(),
});

/* =========================================================
   TYPE EXPORTS
   ========================================================= */

export type TSavedItemType = z.infer<typeof savedItemTypeValidator>;
export type TSaveItem = z.infer<typeof saveItemValidator>;
export type TToggleSavedItem = z.infer<typeof toggleSavedItemValidator>;
export type TUnsaveItemParams = z.infer<typeof unsaveItemParamsValidator>;
export type TSavedItemIdParam = z.infer<typeof savedItemIdParamValidator>;
export type TListSavedItemsQuery = z.infer<typeof listSavedItemsQueryValidator>;
export type TSavedStatus = z.infer<typeof savedStatusValidator>;
export type TClearSavedItemsQuery = z.infer<typeof clearSavedItemsQueryValidator>;