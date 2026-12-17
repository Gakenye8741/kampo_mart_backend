// src/validators/monetization.validator.ts

import { z } from "zod";

/* =========================================================
   SHARED PRIMITIVES
   ========================================================= */

const uuid = z.string().uuid("Must be a valid UUID");

const kes = z
  .number({ error: "Amount is required" })
  .int("Amount must be a whole number")
  .nonnegative("Amount cannot be negative");

const isoDate = z
  .string()
  .datetime({ offset: true })
  .transform((v) => new Date(v));

const dateRange = {
  startsAt: isoDate,
  endsAt: isoDate,
};

/* =========================================================
   ENUM MIRRORS (kept in sync with drizzle/schema.ts)
   ========================================================= */

export const PLAN_TYPES = ["business", "landlord", "brand", "advertiser"] as const;
export const BILLING_INTERVALS = [
  "weekly",
  "monthly",
  "semester",
  "yearly",
] as const;
export const SUBSCRIPTION_STATUSES = [
  "trialing",
  "active",
  "past_due",
  "cancelled",
  "expired",
] as const;

export const BOOST_TARGET_TYPES = [
  "listing",
  "service",
  "hostel",
  "project",
  "event",
  "brand_deal",
] as const;
export const BOOST_STATUSES = [
  "pending",
  "active",
  "expired",
  "cancelled",
] as const;

export const AD_PLACEMENTS = [
  "home_banner",
  "category_top",
  "sidebar",
] as const;
export const AD_STATUSES = [
  "draft",
  "pending",
  "active",
  "paused",
  "expired",
] as const;

export const BROADCAST_STATUSES = [
  "draft",
  "scheduled",
  "sending",
  "sent",
  "failed",
] as const;

export const CHALLENGE_STATUSES = [
  "draft",
  "open",
  "judging",
  "closed",
  "cancelled",
] as const;
export const ENTRY_STATUSES = [
  "submitted",
  "shortlisted",
  "winner",
  "rejected",
] as const;

/* =========================================================
   1. SUBSCRIPTION PLANS
   ========================================================= */

export const createSubscriptionPlanValidator = z
  .object({
    code: z
      .string({ error: "Plan code is required" })
      .trim()
      .min(2, "Code must be at least 2 characters")
      .max(60, "Code cannot exceed 60 characters"),
    name: z
      .string({ error: "Plan name is required" })
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(255, "Name cannot exceed 255 characters"),
    planType: z.enum(PLAN_TYPES, { error: "Invalid plan type" }),
    billingInterval: z.enum(BILLING_INTERVALS, {
      error: "Invalid billing interval",
    }),
    priceKes: kes,
    trialDays: z
      .number()
      .int("Trial days must be a whole number")
      .min(0, "Trial days cannot be negative")
      .max(365, "Trial days is too large")
      .optional()
      .default(0),
    features: z.record(z.string(), z.unknown()).optional().nullable(),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateSubscriptionPlanValidator = createSubscriptionPlanValidator
  .partial()
  .strict();

/* =========================================================
   2. SUBSCRIPTIONS
   ========================================================= */

export const createSubscriptionValidator = z
  .object({
    userId: uuid,
    planId: uuid,
    startTrial: z.boolean().optional().default(false),
  })
  .strict();

export const renewSubscriptionValidator = z
  .object({
    intervalDays: z
      .number()
      .int()
      .min(1, "Interval must be at least 1 day")
      .max(366, "Interval is too large")
      .optional()
      .default(30),
  })
  .strict();

export const cancelSubscriptionValidator = z
  .object({
    atPeriodEnd: z.boolean().optional().default(true),
  })
  .strict();

/* =========================================================
   3. BOOSTS
   ========================================================= */

export const createBoostValidator = z
  .object({
    userId: uuid,
    targetType: z.enum(BOOST_TARGET_TYPES, { error: "Invalid target type" }),
    targetId: uuid,
    amountKes: kes,
  })
  .strict();

export const activateBoostValidator = z
  .object({
    startsAt: isoDate,
    endsAt: isoDate,
  })
  .strict()
  .refine((v) => v.endsAt > v.startsAt, {
    message: "End date must be after start date",
    path: ["endsAt"],
  });

/* =========================================================
   4. ADVERTISEMENTS
   ========================================================= */

export const createAdvertisementValidator = z
  .object({
    advertiserId: uuid,
    campusId: uuid.optional().nullable(),
    title: z
      .string({ error: "Title is required" })
      .trim()
      .min(2, "Title must be at least 2 characters")
      .max(255, "Title cannot exceed 255 characters"),
    imageUrl: z.string().url("Image URL must be a valid URL"),
    targetUrl: z.string().url("Target URL must be a valid URL").optional().nullable(),
    placement: z.enum(AD_PLACEMENTS).optional().default("home_banner"),
    ...dateRange,
    amountKes: kes,
  })
  .strict()
  .refine((v) => v.endsAt > v.startsAt, {
    message: "End date must be after start date",
    path: ["endsAt"],
  });

export const updateAdvertisementStatusValidator = z
  .object({
    status: z.enum(AD_STATUSES, { error: "Invalid ad status" }),
  })
  .strict();

export const getActiveAdsForCampusValidator = z
  .object({
    campusId: uuid,
    placement: z.enum(AD_PLACEMENTS, { error: "Invalid placement" }),
  })
  .strict();

/* =========================================================
   5. CAMPUS BROADCASTS
   ========================================================= */

export const createBroadcastValidator = z
  .object({
    senderId: uuid,
    campusId: uuid,
    title: z
      .string({ error: "Title is required" })
      .trim()
      .min(2, "Title must be at least 2 characters")
      .max(255, "Title cannot exceed 255 characters"),
    body: z
      .string({ error: "Body is required" })
      .trim()
      .min(1, "Body cannot be empty"),
    amountKes: kes,
  })
  .strict();

export const scheduleBroadcastValidator = z
  .object({
    scheduledAt: isoDate,
  })
  .strict();

export const markBroadcastSentValidator = z
  .object({
    recipientCount: z
      .number()
      .int("Recipient count must be a whole number")
      .min(0, "Recipient count cannot be negative"),
  })
  .strict();

/* =========================================================
   6. SPONSORED CHALLENGES
   ========================================================= */

export const createSponsoredChallengeValidator = z
  .object({
    brandId: uuid.optional().nullable(),
    campusId: uuid.optional().nullable(),
    title: z
      .string({ error: "Title is required" })
      .trim()
      .min(2, "Title must be at least 2 characters")
      .max(255, "Title cannot exceed 255 characters"),
    description: z
      .string({ error: "Description is required" })
      .trim()
      .min(1, "Description cannot be empty"),
    prizeDescription: z.string().trim().optional().nullable(),
    ...dateRange,
  })
  .strict()
  .refine((v) => v.endsAt > v.startsAt, {
    message: "End date must be after start date",
    path: ["endsAt"],
  });

export const updateSponsoredChallengeStatusValidator = z
  .object({
    status: z.enum(CHALLENGE_STATUSES, { error: "Invalid challenge status" }),
  })
  .strict();

/* =========================================================
   7. CHALLENGE ENTRIES
   ========================================================= */

export const createChallengeEntryValidator = z
  .object({
    challengeId: uuid,
    userId: uuid,
    projectId: uuid.optional().nullable(),
    title: z
      .string({ error: "Title is required" })
      .trim()
      .min(2, "Title must be at least 2 characters")
      .max(255, "Title cannot exceed 255 characters"),
    description: z.string().trim().optional().nullable(),
    mediaUrl: z.string().url("Media URL must be a valid URL").optional().nullable(),
  })
  .strict();

export const updateChallengeEntryStatusValidator = z
  .object({
    status: z.enum(ENTRY_STATUSES, { error: "Invalid entry status" }),
    score: z
      .number()
      .int("Score must be a whole number")
      .min(0, "Score cannot be negative")
      .optional(),
  })
  .strict();

export const markChallengeWinnerValidator = z
  .object({
    score: z
      .number()
      .int("Score must be a whole number")
      .min(0, "Score cannot be negative")
      .optional(),
  })
  .strict();

/* =========================================================
   LIST / FILTER VALIDATORS
   ========================================================= */

export const listSubscriptionPlansValidator = z
  .object({
    planType: z.enum(PLAN_TYPES).optional(),
    billingInterval: z.enum(BILLING_INTERVALS).optional(),
    activeOnly: z
      .union([z.boolean(), z.string()])
      .transform((v) => v === true || v === "true")
      .optional(),
  })
  .strict();

export const listAdvertisementsValidator = z
  .object({
    advertiserId: uuid.optional(),
    campusId: uuid.optional(),
    placement: z.enum(AD_PLACEMENTS).optional(),
    status: z.enum(AD_STATUSES).optional(),
  })
  .strict();

export const listSponsoredChallengesValidator = z
  .object({
    campusId: uuid.optional(),
    brandId: uuid.optional(),
    status: z.enum(CHALLENGE_STATUSES).optional(),
  })
  .strict();

export const listBroadcastsValidator = z
  .object({
    campusId: uuid,
    status: z.enum(BROADCAST_STATUSES).optional(),
  })
  .strict();

/* =========================================================
   TYPE EXPORTS
   ========================================================= */

/* ---- 1. Subscription plans ---- */
export type TCreateSubscriptionPlan = z.infer<
  typeof createSubscriptionPlanValidator
>;
export type TUpdateSubscriptionPlan = z.infer<
  typeof updateSubscriptionPlanValidator
>;
export type TListSubscriptionPlans = z.infer<
  typeof listSubscriptionPlansValidator
>;

/* ---- 2. Subscriptions ---- */
export type TCreateSubscription = z.infer<typeof createSubscriptionValidator>;
export type TRenewSubscription = z.infer<typeof renewSubscriptionValidator>;
export type TCancelSubscription = z.infer<typeof cancelSubscriptionValidator>;

/* ---- 3. Boosts ---- */
export type TCreateBoost = z.infer<typeof createBoostValidator>;
export type TActivateBoost = z.infer<typeof activateBoostValidator>;

/* ---- 4. Advertisements ---- */
export type TCreateAdvertisement = z.infer<
  typeof createAdvertisementValidator
>;
export type TUpdateAdvertisementStatus = z.infer<
  typeof updateAdvertisementStatusValidator
>;
export type TGetActiveAdsForCampus = z.infer<
  typeof getActiveAdsForCampusValidator
>;
export type TListAdvertisements = z.infer<typeof listAdvertisementsValidator>;

/* ---- 5. Broadcasts ---- */
export type TCreateBroadcast = z.infer<typeof createBroadcastValidator>;
export type TScheduleBroadcast = z.infer<typeof scheduleBroadcastValidator>;
export type TMarkBroadcastSent = z.infer<typeof markBroadcastSentValidator>;
export type TListBroadcasts = z.infer<typeof listBroadcastsValidator>;

/* ---- 6. Sponsored challenges ---- */
export type TCreateSponsoredChallenge = z.infer<
  typeof createSponsoredChallengeValidator
>;
export type TUpdateSponsoredChallengeStatus = z.infer<
  typeof updateSponsoredChallengeStatusValidator
>;
export type TListSponsoredChallenges = z.infer<
  typeof listSponsoredChallengesValidator
>;

/* ---- 7. Challenge entries ---- */
export type TCreateChallengeEntry = z.infer<
  typeof createChallengeEntryValidator
>;
export type TUpdateChallengeEntryStatus = z.infer<
  typeof updateChallengeEntryStatusValidator
>;
export type TMarkChallengeWinner = z.infer<typeof markChallengeWinnerValidator>;