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
// Who can see an ad:
//   campus       -> one campus      (campusId)
//   multi_campus -> two or more     (campusIds)
//   national     -> every campus
export const AD_SCOPES = ["campus", "multi_campus", "national"] as const;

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

const adTitle = z
  .string({ error: "Title is required" })
  .trim()
  .min(2, "Title must be at least 2 characters")
  .max(255, "Title cannot exceed 255 characters");

const adImageUrl = z.string().url("Image URL must be a valid URL");
const adTargetUrl = z.string().url("Target URL must be a valid URL");

// de-duplicated list of campus ids
const adCampusIds = z
  .array(uuid, { error: "Campuses must be a list" })
  .max(200, "Too many campuses selected")
  .transform((ids) => Array.from(new Set(ids)));

type AdTargetingFields = {
  scope?: (typeof AD_SCOPES)[number];
  campusId?: string | null;
  campusIds?: string[] | null;
};

/** Checks that the targeting fields match the chosen scope. */
const addTargetingIssues = (
  v: AdTargetingFields,
  ctx: { addIssue: (issue: any) => void }
) => {
  if (v.scope === "campus" && !v.campusId)
    ctx.addIssue({
      code: "custom",
      path: ["campusId"],
      message: "Choose the campus for this ad",
    });

  if (v.scope === "multi_campus" && (v.campusIds?.length ?? 0) < 2)
    ctx.addIssue({
      code: "custom",
      path: ["campusIds"],
      message: "Choose at least two campuses",
    });
};

const hasAtLeastOneField = (v: object) => Object.keys(v).length > 0;

const datesInOrder = (v: { startsAt?: Date; endsAt?: Date }) =>
  !v.startsAt || !v.endsAt || v.endsAt > v.startsAt;

export const createAdvertisementValidator = z
  .object({
    advertiserId: uuid,
    scope: z
      .enum(AD_SCOPES, { error: "Invalid ad scope" })
      .optional()
      .default("campus"),
    campusId: uuid.optional().nullable(),
    campusIds: adCampusIds.optional().nullable(),
    title: adTitle,
    imageUrl: adImageUrl,
    targetUrl: adTargetUrl.optional().nullable(),
    placement: z.enum(AD_PLACEMENTS).optional().default("home_banner"),
    ...dateRange,
    amountKes: kes,
  })
  .strict()
  .refine((v) => v.endsAt > v.startsAt, {
    message: "End date must be after start date",
    path: ["endsAt"],
  })
  .superRefine(addTargetingIssues);

// Fields an owner may change on their own ad. The price (amountKes), status
// and advertiser can never be changed here.
const ownAdEditableShape = {
  title: adTitle.optional(),
  imageUrl: adImageUrl.optional(),
  targetUrl: adTargetUrl.nullable().optional(),
  startsAt: isoDate.optional(),
  endsAt: isoDate.optional(),
  scope: z.enum(AD_SCOPES, { error: "Invalid ad scope" }).optional(),
  campusId: uuid.nullable().optional(),
  campusIds: adCampusIds.nullable().optional(),
};

// Owner: PATCH /ads/:id
// When changing the scope, send the matching campus fields too.
export const updateOwnAdvertisementValidator = z
  .object(ownAdEditableShape)
  .strict()
  .refine(hasAtLeastOneField, {
    message: "Provide at least one field to update",
  })
  .refine(datesInOrder, {
    message: "End date must be after start date",
    path: ["endsAt"],
  })
  .superRefine(addTargetingIssues);

// Admin: PATCH /ads/:id (any field, including price, placement and status)
export const updateAdvertisementValidator = z
  .object({
    ...ownAdEditableShape,
    placement: z.enum(AD_PLACEMENTS, { error: "Invalid placement" }).optional(),
    status: z.enum(AD_STATUSES, { error: "Invalid ad status" }).optional(),
    amountKes: kes.optional(),
  })
  .strict()
  .refine(hasAtLeastOneField, {
    message: "Provide at least one field to update",
  })
  .refine(datesInOrder, {
    message: "End date must be after start date",
    path: ["endsAt"],
  })
  .superRefine(addTargetingIssues);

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
    campusId: uuid.optional(), // matches that campus's ads, several-campus ads and national ads
    placement: z.enum(AD_PLACEMENTS).optional(),
    status: z.enum(AD_STATUSES).optional(),
  })
  .strict();

// GET /ads/me
export const listMyAdvertisementsValidator = z
  .object({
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
export type AdScope = (typeof AD_SCOPES)[number];
export type TUpdateOwnAdvertisement = z.infer<
  typeof updateOwnAdvertisementValidator
>;
export type TUpdateAdvertisement = z.infer<typeof updateAdvertisementValidator>;
export type TListMyAdvertisements = z.infer<
  typeof listMyAdvertisementsValidator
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