// src/validators/review.validator.ts

import { z } from "zod";

/* =========================================================
   SHARED PRIMITIVES
   ========================================================= */

const uuid = (label: string) =>
  z.string({ error: `${label} is required` }).uuid(`${label} must be a valid UUID`);

const rating = z
  .number({ error: "Rating is required" })
  .int("Rating must be a whole number")
  .min(1, "Rating must be at least 1")
  .max(5, "Rating cannot be more than 5");

const title = z
  .string()
  .trim()
  .min(2, "Title must be at least 2 characters long")
  .max(255, "Title cannot exceed 255 characters");

const body = z
  .string()
  .trim()
  .min(1, "Review text cannot be empty")
  .max(2000, "Review text cannot exceed 2000 characters");

const replyBody = z
  .string({ error: "Reply text is required" })
  .trim()
  .min(1, "Reply text cannot be empty")
  .max(1000, "Reply text cannot exceed 1000 characters");

export const REVIEW_STATUSES = ["published", "hidden", "removed"] as const;
const reviewStatus = z.enum(REVIEW_STATUSES, {
  error: "Status must be published, hidden or removed",
});

/* =========================================================
   REVIEW TARGET  (exactly ONE of the six)
   ========================================================= */

export const REVIEW_TARGET_KEYS = [
  "listingId",
  "serviceId",
  "hostelId",
  "brandId",
  "businessId",
  "productId",
] as const;

const targetShape = {
  listingId: uuid("Listing ID").optional(),
  serviceId: uuid("Service ID").optional(),
  hostelId: uuid("Hostel ID").optional(),
  brandId: uuid("Brand ID").optional(),
  businessId: uuid("Business ID").optional(),
  productId: uuid("Product ID").optional(),
};

const hasExactlyOneTarget = (v: Partial<Record<(typeof REVIEW_TARGET_KEYS)[number], unknown>>) =>
  REVIEW_TARGET_KEYS.filter((k) => v[k] !== undefined && v[k] !== null).length === 1;

const ONE_TARGET_MESSAGE =
  "Provide exactly one of listingId, serviceId, hostelId, brandId, businessId or productId";

/* =========================================================
   CREATE / UPDATE REVIEW
   =========================================================
   reviewerId, revieweeId and isVerifiedPurchase are NOT accepted
   from the client (.strict() rejects them). The controller sets:
     reviewerId         <- logged-in user
     revieweeId         <- resolveRevieweeIdService(target)
     isVerifiedPurchase <- hasCompletedTradeService(...)
   ========================================================= */

export const createReviewValidator = z
  .object({
    ...targetShape,
    rating,
    title: title.optional().nullable(),
    body: body.optional().nullable(),
  })
  .strict()
  .refine(hasExactlyOneTarget, {
    message: ONE_TARGET_MESSAGE,
    path: ["listingId"],
  });

export const updateReviewValidator = z
  .object({
    rating: rating.optional(),
    title: title.optional().nullable(),
    body: body.optional().nullable(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, {
    message: "Provide at least one field to update",
    path: ["rating"],
  });

/* =========================================================
   MODERATION (admin)
   ========================================================= */

export const setReviewStatusValidator = z
  .object({
    status: reviewStatus,
  })
  .strict();

export const bulkSetReviewStatusValidator = z
  .object({
    ids: z
      .array(uuid("Review ID"), { error: "Review IDs are required" })
      .min(1, "Provide at least one review ID")
      .max(100, "You can update at most 100 reviews at once"),
    status: reviewStatus,
  })
  .strict();

/* =========================================================
   REPLIES
   ========================================================= */

export const createReplyValidator = z
  .object({
    body: replyBody,
  })
  .strict();

export const updateReplyValidator = createReplyValidator;

/* =========================================================
   PARAMS
   ========================================================= */

export const reviewIdParamValidator = z.object({
  id: uuid("Review ID"),
});

export const replyIdParamValidator = z.object({
  id: uuid("Reply ID"),
});

export const reviewReplyParamValidator = z.object({
  reviewId: uuid("Review ID"),
});

export const userIdParamValidator = z.object({
  userId: uuid("User ID"),
});

/* =========================================================
   QUERIES (list / summary)
   ========================================================= */

const pagination = {
  limit: z.coerce
    .number({ error: "Limit must be a number" })
    .int()
    .min(1, "Limit must be at least 1")
    .max(100, "Limit cannot exceed 100")
    .optional(),
  offset: z.coerce
    .number({ error: "Offset must be a number" })
    .int()
    .min(0, "Offset cannot be negative")
    .optional(),
};

export const listOptionsValidator = z.object(pagination);

/** GET reviews for one target, or its rating summary. */
export const reviewTargetQueryValidator = z
  .object({
    ...targetShape,
    ...pagination,
  })
  .refine(hasExactlyOneTarget, {
    message: ONE_TARGET_MESSAGE,
    path: ["listingId"],
  });

/** Admin: list reviews by moderation status. */
export const reviewStatusQueryValidator = z.object({
  status: reviewStatus,
  ...pagination,
});

/* =========================================================
   TYPE EXPORTS
   ========================================================= */

export type TCreateReview = z.infer<typeof createReviewValidator>;
export type TUpdateReview = z.infer<typeof updateReviewValidator>;
export type TSetReviewStatus = z.infer<typeof setReviewStatusValidator>;
export type TBulkSetReviewStatus = z.infer<typeof bulkSetReviewStatusValidator>;
export type TCreateReply = z.infer<typeof createReplyValidator>;
export type TUpdateReply = z.infer<typeof updateReplyValidator>;
export type TReviewIdParam = z.infer<typeof reviewIdParamValidator>;
export type TReplyIdParam = z.infer<typeof replyIdParamValidator>;
export type TReviewReplyParam = z.infer<typeof reviewReplyParamValidator>;
export type TUserIdParam = z.infer<typeof userIdParamValidator>;
export type TListOptions = z.infer<typeof listOptionsValidator>;
export type TReviewTargetQuery = z.infer<typeof reviewTargetQueryValidator>;
export type TReviewStatusQuery = z.infer<typeof reviewStatusQueryValidator>;