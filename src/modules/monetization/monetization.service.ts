// src/services/monetization.service.ts
import db from "../../drizzle/db";
import { eq, and, or, inArray, desc, asc, lte, gte, sql } from "drizzle-orm";
import {
  subscriptionPlans,
  subscriptions,
  boosts,
  advertisements,
  campuses,
  campusBroadcasts,
  sponsoredChallenges,
  challengeEntries,
  TSelectSubscriptionPlan,
  TInsertSubscriptionPlan,
  TSelectSubscription,
  TInsertSubscription,
  TSelectBoost,
  TInsertBoost,
  TSelectAdvertisement,
  TInsertAdvertisement,
  TSelectCampusBroadcast,
  TInsertCampusBroadcast,
  TSelectSponsoredChallenge,
  TInsertSponsoredChallenge,
  TSelectChallengeEntry,
  TInsertChallengeEntry,
} from "../../drizzle/schema";
import { isUniqueViolation, notFound, ServiceError } from "../services/errors";


/* =========================================================
   HELPERS
   ========================================================= */

const addDays = (d: Date, days: number) =>
  new Date(d.getTime() + days * 24 * 60 * 60 * 1000);

/* =========================================================
   1. SUBSCRIPTION PLANS
   ========================================================= */

export const createSubscriptionPlanService = async (
  data: TInsertSubscriptionPlan
): Promise<TSelectSubscriptionPlan> => {
  try {
    const [row] = await db.insert(subscriptionPlans).values(data).returning();
    if (!row) throw new ServiceError("Failed to create plan", "DB_ERROR", 500);
    return row;
  } catch (err) {
    if (isUniqueViolation(err))
      throw new ServiceError("Plan code already exists", "CONFLICT", 409);
    throw err;
  }
};

export const getSubscriptionPlanByIdService = (id: string) =>
  db.query.subscriptionPlans.findFirst({
    where: eq(subscriptionPlans.id, id),
  });

export const getSubscriptionPlanByCodeService = (code: string) =>
  db.query.subscriptionPlans.findFirst({
    where: eq(subscriptionPlans.code, code),
  });

export const listSubscriptionPlansService = (opts?: {
  planType?: TInsertSubscriptionPlan["planType"];
  billingInterval?: TInsertSubscriptionPlan["billingInterval"];
  activeOnly?: boolean;
}) => {
  const conds = [];
  if (opts?.planType) conds.push(eq(subscriptionPlans.planType, opts.planType));
  if (opts?.billingInterval)
    conds.push(eq(subscriptionPlans.billingInterval, opts.billingInterval));
  if (opts?.activeOnly) conds.push(eq(subscriptionPlans.isActive, true));
  return db.query.subscriptionPlans.findMany({
    where: conds.length ? and(...conds) : undefined,
    orderBy: [asc(subscriptionPlans.priceKes)],
  });
};

export const updateSubscriptionPlanService = async (
  id: string,
  data: Partial<TInsertSubscriptionPlan>
): Promise<TSelectSubscriptionPlan> => {
  const [row] = await db
    .update(subscriptionPlans)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(subscriptionPlans.id, id))
    .returning();
  if (!row) throw notFound("Subscription plan");
  return row;
};

export const deactivateSubscriptionPlanService = async (id: string) =>
  updateSubscriptionPlanService(id, { isActive: false });

/* =========================================================
   2. SUBSCRIPTIONS
   ========================================================= */

export const createSubscriptionService = async (input: {
  userId: string;
  planId: string;
  startTrial?: boolean;
}): Promise<TSelectSubscription> => {
  const plan = await db.query.subscriptionPlans.findFirst({
    where: eq(subscriptionPlans.id, input.planId),
  });
  if (!plan) throw notFound("Subscription plan");

  const now = new Date();
  const trialDays = input.startTrial ? plan.trialDays : 0;
  const trialEndsAt = trialDays > 0 ? addDays(now, trialDays) : null;
  const periodEnd = addDays(now, trialDays > 0 ? trialDays : 30);

  const [row] = await db
    .insert(subscriptions)
    .values({
      userId: input.userId,
      planId: input.planId,
      status: trialDays > 0 ? "trialing" : "active",
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEndsAt,
    })
    .returning();
  if (!row)
    throw new ServiceError("Failed to create subscription", "DB_ERROR", 500);
  return row;
};

export const getSubscriptionByIdService = (id: string) =>
  db.query.subscriptions.findFirst({
    where: eq(subscriptions.id, id),
    with: { plan: true },
  });

export const getActiveSubscriptionForUserService = (userId: string) =>
  db.query.subscriptions.findFirst({
    where: eq(subscriptions.userId, userId),
    orderBy: [desc(subscriptions.createdAt)],
    with: { plan: true },
  });

export const listUserSubscriptionsService = (userId: string) =>
  db.query.subscriptions.findMany({
    where: eq(subscriptions.userId, userId),
    orderBy: [desc(subscriptions.createdAt)],
    with: { plan: true },
  });

export const renewSubscriptionService = async (
  id: string,
  intervalDays = 30
): Promise<TSelectSubscription> => {
  const existing = await db.query.subscriptions.findFirst({
    where: eq(subscriptions.id, id),
  });
  if (!existing) throw notFound("Subscription");
  const now = new Date();
  const [row] = await db
    .update(subscriptions)
    .set({
      status: "active",
      currentPeriodStart: now,
      currentPeriodEnd: addDays(now, intervalDays),
      updatedAt: now,
    })
    .where(eq(subscriptions.id, id))
    .returning();
  return row!;
};

export const cancelSubscriptionService = async (
  id: string,
  atPeriodEnd = true
): Promise<TSelectSubscription> => {
  const [row] = await db
    .update(subscriptions)
    .set({
      cancelAtPeriodEnd: atPeriodEnd,
      cancelledAt: atPeriodEnd ? null : new Date(),
      status: atPeriodEnd ? undefined : "cancelled",
      updatedAt: new Date(),
    })
    .where(eq(subscriptions.id, id))
    .returning();
  if (!row) throw notFound("Subscription");
  return row;
};

export const markSubscriptionPastDueService = async (id: string) => {
  const [row] = await db
    .update(subscriptions)
    .set({ status: "past_due", updatedAt: new Date() })
    .where(eq(subscriptions.id, id))
    .returning();
  if (!row) throw notFound("Subscription");
  return row;
};

export const expireSubscriptionService = async (id: string) => {
  const [row] = await db
    .update(subscriptions)
    .set({ status: "expired", updatedAt: new Date() })
    .where(eq(subscriptions.id, id))
    .returning();
  if (!row) throw notFound("Subscription");
  return row;
};

/* =========================================================
   3. BOOSTS
   ========================================================= */

export const createBoostService = async (
  data: TInsertBoost
): Promise<TSelectBoost> => {
  const [row] = await db.insert(boosts).values(data).returning();
  if (!row) throw new ServiceError("Failed to create boost", "DB_ERROR", 500);
  return row;
};

export const getBoostByIdService = (id: string) =>
  db.query.boosts.findFirst({ where: eq(boosts.id, id) });

export const listBoostsByUserService = (userId: string) =>
  db.query.boosts.findMany({
    where: eq(boosts.userId, userId),
    orderBy: [desc(boosts.createdAt)],
  });

export const listBoostsByTargetService = (
  targetType: TInsertBoost["targetType"],
  targetId: string
) =>
  db.query.boosts.findMany({
    where: and(
      eq(boosts.targetType, targetType),
      eq(boosts.targetId, targetId)
    ),
    orderBy: [desc(boosts.createdAt)],
  });

export const activateBoostService = async (
  id: string,
  startsAt: Date,
  endsAt: Date
): Promise<TSelectBoost> => {
  const [row] = await db
    .update(boosts)
    .set({ status: "active", startsAt, endsAt, updatedAt: new Date() })
    .where(eq(boosts.id, id))
    .returning();
  if (!row) throw notFound("Boost");
  return row;
};

export const cancelBoostService = async (id: string): Promise<TSelectBoost> => {
  const [row] = await db
    .update(boosts)
    .set({ status: "cancelled", updatedAt: new Date() })
    .where(eq(boosts.id, id))
    .returning();
  if (!row) throw notFound("Boost");
  return row;
};

export const expireEndedBoostsService = async (): Promise<number> => {
  const now = new Date();
  const rows = await db
    .update(boosts)
    .set({ status: "expired", updatedAt: now })
    .where(and(eq(boosts.status, "active"), lte(boosts.endsAt, now)))
    .returning({ id: boosts.id });
  return rows.length;
};

/* =========================================================
   4. ADVERTISEMENTS
   =========================================================
   Targeting (who sees the ad):
     scope = "campus"       -> exactly one campus   (campusId)
     scope = "multi_campus" -> several campuses     (campusIds, 2 or more)
     scope = "national"     -> every campus
   ========================================================= */

export type AdScope = "campus" | "multi_campus" | "national";

type AdTargetingInput = {
  scope?: AdScope;
  campusId?: string | null;
  campusIds?: string[] | null;
};

export type CreateAdvertisementInput = Omit<
  TInsertAdvertisement,
  "scope" | "campusId" | "campusIds"
> &
  AdTargetingInput;

// Ad statuses (from your enum): draft, pending, active, paused, expired.
//   draft   = not submitted / sent back by an admin for changes
//   pending = waiting for admin approval
// Owners can edit until the ad has expired.
const OWNER_EDITABLE_STATUSES: string[] = ["draft", "pending", "active", "paused"];
// Targeting and dates change the price, so they can only be edited before the
// ad is approved.
const OWNER_SCHEDULE_EDITABLE_STATUSES: string[] = ["draft", "pending"];
const OWNER_CANCELLABLE_STATUSES: string[] = ["draft", "pending", "paused", "active"];

/** Validates targeting and returns exactly the columns to store. */
const normalizeAdTargeting = (t: AdTargetingInput) => {
  const scope: AdScope = t.scope ?? "campus";

  if (scope === "national") {
    return { scope, campusId: null, campusIds: [] as string[] };
  }

  if (scope === "multi_campus") {
    const ids = Array.from(new Set((t.campusIds ?? []).filter(Boolean)));
    if (ids.length < 2)
      throw new ServiceError(
        "Select at least two campuses for a multi-campus ad",
        "VALIDATION_ERROR",
        400
      );
    return { scope, campusId: null, campusIds: ids };
  }

  if (!t.campusId)
    throw new ServiceError(
      "A campus is required for a single-campus ad",
      "VALIDATION_ERROR",
      400
    );
  return { scope, campusId: t.campusId, campusIds: [] as string[] };
};

/** SQL condition: "this ad is shown on the given campus". */
const adTargetsCampus = (campusId: string) =>
  or(
    eq(advertisements.scope, "national"),
    eq(advertisements.campusId, campusId),
    sql`${campusId}::uuid = ANY(${advertisements.campusIds})`
  )!;

const assertAdDates = (startsAt?: Date, endsAt?: Date) => {
  if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime())
    throw new ServiceError(
      "The ad end date must be after the start date",
      "VALIDATION_ERROR",
      400
    );
};

export const createAdvertisementService = async (
  input: CreateAdvertisementInput
): Promise<TSelectAdvertisement> => {
  const targeting = normalizeAdTargeting(input);
  assertAdDates(input.startsAt as Date, input.endsAt as Date);

  const [row] = await db
    .insert(advertisements)
    .values({
      ...input,
      ...targeting,
    } as TInsertAdvertisement)
    .returning();
  if (!row)
    throw new ServiceError("Failed to create advertisement", "DB_ERROR", 500);
  return row;
};

export const getAdvertisementByIdService = (id: string) =>
  db.query.advertisements.findFirst({ where: eq(advertisements.id, id) });

/** Ad + advertiser + the campuses it targets (for admin review screens). */
export const getAdvertisementWithTargetingService = async (id: string) => {
  const ad = await db.query.advertisements.findFirst({
    where: eq(advertisements.id, id),
    with: { advertiser: true, campus: true },
  });
  if (!ad) throw notFound("Advertisement");

  const ids = (ad.campusIds as string[] | null) ?? [];
  const targetCampuses =
    ad.scope === "multi_campus" && ids.length > 0
      ? await db.query.campuses.findMany({ where: inArray(campuses.id, ids) })
      : [];

  return { ...ad, targetCampuses };
};

export const listAdvertisementsService = (opts?: {
  advertiserId?: string;
  campusId?: string; // matches single, multi-campus and national ads
  placement?: TSelectAdvertisement["placement"];
  status?: TSelectAdvertisement["status"];
}) => {
  const conds = [];
  if (opts?.advertiserId)
    conds.push(eq(advertisements.advertiserId, opts.advertiserId));
  if (opts?.campusId) conds.push(adTargetsCampus(opts.campusId));
  if (opts?.placement) conds.push(eq(advertisements.placement, opts.placement));
  if (opts?.status) conds.push(eq(advertisements.status, opts.status));
  return db.query.advertisements.findMany({
    where: conds.length ? and(...conds) : undefined,
    orderBy: [desc(advertisements.createdAt)],
  });
};

/** The owner's own ads, every status (use for GET /ads/me). */
export const listMyAdvertisementsService = (
  advertiserId: string,
  opts?: { status?: TSelectAdvertisement["status"] }
) => listAdvertisementsService({ advertiserId, status: opts?.status });

/** Loads an ad and makes sure it belongs to the advertiser. */
const getOwnedAdvertisement = async (id: string, advertiserId: string) => {
  const ad = await getAdvertisementByIdService(id);
  if (!ad) throw notFound("Advertisement");
  if (ad.advertiserId !== advertiserId)
    throw new ServiceError(
      "You can only manage your own ads",
      "FORBIDDEN",
      403
    );
  return ad;
};

/**
 * Owner edits their ad.
 *  - title / image / link: allowed until the ad has ended. If the ad was already
 *    approved (or sent back as "draft") it goes back to "pending" for a new review.
 *  - targeting / dates: only before approval (status draft or pending).
 *  - the price (amountKes) can never be changed by the owner.
 */
export const updateOwnAdvertisementService = async (
  id: string,
  advertiserId: string,
  patch: Partial<
    Pick<
      TInsertAdvertisement,
      "title" | "imageUrl" | "targetUrl" | "startsAt" | "endsAt"
    >
  > &
    AdTargetingInput
): Promise<TSelectAdvertisement> => {
  const ad = await getOwnedAdvertisement(id, advertiserId);
  const status = ad.status as string;

  if (!OWNER_EDITABLE_STATUSES.includes(status))
    throw new ServiceError(
      "This ad has ended and can no longer be edited",
      "CONFLICT",
      409
    );

  const { scope, campusId, campusIds, startsAt, endsAt, ...content } = patch;

  const changesTargeting =
    scope !== undefined || campusId !== undefined || campusIds !== undefined;
  const changesSchedule = startsAt !== undefined || endsAt !== undefined;

  if (
    (changesTargeting || changesSchedule) &&
    !OWNER_SCHEDULE_EDITABLE_STATUSES.includes(status)
  )
    throw new ServiceError(
      "Targeting and dates can't be changed after your ad is approved. Create a new ad instead.",
      "CONFLICT",
      409
    );

  const contentChanged = (["title", "imageUrl", "targetUrl"] as const).some(
    (k) => content[k] !== undefined && content[k] !== ad[k]
  );

  if (!contentChanged && !changesTargeting && !changesSchedule)
    throw new ServiceError("Nothing to update", "VALIDATION_ERROR", 400);

  const targeting = changesTargeting
    ? normalizeAdTargeting({
        scope: scope ?? (ad.scope as AdScope),
        campusId: campusId ?? ad.campusId,
        campusIds: campusIds ?? (ad.campusIds as string[] | null),
      })
    : {};

  assertAdDates(
    (startsAt ?? ad.startsAt) as Date,
    (endsAt ?? ad.endsAt) as Date
  );

  // Edited content must be reviewed again.
  const needsReview = status === "draft" || (contentChanged && status !== "pending");

  const [row] = await db
    .update(advertisements)
    .set({
      ...content,
      ...(startsAt ? { startsAt } : {}),
      ...(endsAt ? { endsAt } : {}),
      ...targeting,
      ...(needsReview
        ? { status: "pending" as TInsertAdvertisement["status"] }
        : {}),
      updatedAt: new Date(),
    })
    .where(eq(advertisements.id, id))
    .returning();
  if (!row) throw notFound("Advertisement");
  return row;
};

/** Admin edits any field of any ad (including price and status). */
export const updateAdvertisementService = async (
  id: string,
  patch: Partial<
    Omit<
      TInsertAdvertisement,
      "id" | "advertiserId" | "scope" | "campusId" | "campusIds" | "impressions" | "clicks"
    >
  > &
    AdTargetingInput
): Promise<TSelectAdvertisement> => {
  const ad = await getAdvertisementByIdService(id);
  if (!ad) throw notFound("Advertisement");

  const { scope, campusId, campusIds, ...fields } = patch;
  const changesTargeting =
    scope !== undefined || campusId !== undefined || campusIds !== undefined;

  const targeting = changesTargeting
    ? normalizeAdTargeting({
        scope: scope ?? (ad.scope as AdScope),
        campusId: campusId ?? ad.campusId,
        campusIds: campusIds ?? (ad.campusIds as string[] | null),
      })
    : {};

  assertAdDates(
    (fields.startsAt ?? ad.startsAt) as Date,
    (fields.endsAt ?? ad.endsAt) as Date
  );

  const [row] = await db
    .update(advertisements)
    .set({ ...fields, ...targeting, updatedAt: new Date() })
    .where(eq(advertisements.id, id))
    .returning();
  if (!row) throw notFound("Advertisement");
  return row;
};

/** Owner cancels their own ad (it stops running and becomes "expired"). */
export const cancelOwnAdvertisementService = async (
  id: string,
  advertiserId: string
): Promise<TSelectAdvertisement> => {
  const ad = await getOwnedAdvertisement(id, advertiserId);

  if (!OWNER_CANCELLABLE_STATUSES.includes(ad.status as string))
    throw new ServiceError(
      "This ad can no longer be cancelled",
      "CONFLICT",
      409
    );

  return updateAdvertisementStatusService(id, "expired");
};

/** Admin: approve / reject / pause / activate any ad. */
export const updateAdvertisementStatusService = async (
  id: string,
  status: TInsertAdvertisement["status"]
): Promise<TSelectAdvertisement> => {
  const [row] = await db
    .update(advertisements)
    .set({ status, updatedAt: new Date() })
    .where(eq(advertisements.id, id))
    .returning();
  if (!row) throw notFound("Advertisement");
  return row;
};

export const recordAdImpressionService = async (id: string) => {
  await db
    .update(advertisements)
    .set({ impressions: sql`${advertisements.impressions} + 1` })
    .where(eq(advertisements.id, id));
};

export const recordAdClickService = async (id: string) => {
  await db
    .update(advertisements)
    .set({ clicks: sql`${advertisements.clicks} + 1` })
    .where(eq(advertisements.id, id));
};

/** Live ads for a campus: its own ads + multi-campus ads that include it + national ads. */
export const getActiveAdsForCampusService = (
  campusId: string,
  placement: TSelectAdvertisement["placement"]
) => {
  const now = new Date();
  return db.query.advertisements.findMany({
    where: and(
      adTargetsCampus(campusId),
      eq(advertisements.placement, placement),
      eq(advertisements.status, "active"),
      lte(advertisements.startsAt, now),
      gte(advertisements.endsAt, now)
    ),
    orderBy: [desc(advertisements.createdAt)],
  });
};

/** Totals for the owner's dashboard (GET /ads/me/stats). */
export const getAdvertiserStatsService = async (advertiserId: string) => {
  const [row] = await db
    .select({
      totalAds: sql<number>`count(*)::int`,
      impressions: sql<number>`coalesce(sum(${advertisements.impressions}), 0)::int`,
      clicks: sql<number>`coalesce(sum(${advertisements.clicks}), 0)::int`,
    })
    .from(advertisements)
    .where(eq(advertisements.advertiserId, advertiserId));

  const impressions = row?.impressions ?? 0;
  const clicks = row?.clicks ?? 0;
  return {
    totalAds: row?.totalAds ?? 0,
    impressions,
    clicks,
    // click-through rate, in percent
    ctr: impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(2)) : 0,
  };
};

/** Cron job: mark active ads whose end date has passed as expired. */
export const expireEndedAdvertisementsService = async (): Promise<number> => {
  const now = new Date();
  const rows = await db
    .update(advertisements)
    .set({ status: "expired" as TInsertAdvertisement["status"], updatedAt: now })
    .where(and(eq(advertisements.status, "active"), lte(advertisements.endsAt, now)))
    .returning({ id: advertisements.id });
  return rows.length;
};

/* =========================================================
   5. CAMPUS BROADCASTS
   ========================================================= */

export const createBroadcastService = async (
  data: TInsertCampusBroadcast
): Promise<TSelectCampusBroadcast> => {
  const [row] = await db.insert(campusBroadcasts).values(data).returning();
  if (!row) throw new ServiceError("Failed to create broadcast", "DB_ERROR", 500);
  return row;
};

export const getBroadcastByIdService = (id: string) =>
  db.query.campusBroadcasts.findFirst({
    where: eq(campusBroadcasts.id, id),
  });

export const listBroadcastsByCampusService = (
  campusId: string,
  opts?: { status?: TInsertCampusBroadcast["status"] }
) => {
  const conds = [eq(campusBroadcasts.campusId, campusId)];
  if (opts?.status) conds.push(eq(campusBroadcasts.status, opts.status));
  return db.query.campusBroadcasts.findMany({
    where: and(...conds),
    orderBy: [desc(campusBroadcasts.createdAt)],
  });
};

export const listBroadcastsBySenderService = (senderId: string) =>
  db.query.campusBroadcasts.findMany({
    where: eq(campusBroadcasts.senderId, senderId),
    orderBy: [desc(campusBroadcasts.createdAt)],
  });

export const scheduleBroadcastService = async (
  id: string,
  scheduledAt: Date
): Promise<TSelectCampusBroadcast> => {
  const [row] = await db
    .update(campusBroadcasts)
    .set({ status: "scheduled", scheduledAt, updatedAt: new Date() })
    .where(eq(campusBroadcasts.id, id))
    .returning();
  if (!row) throw notFound("Broadcast");
  return row;
};

export const markBroadcastSentService = async (
  id: string,
  recipientCount: number
): Promise<TSelectCampusBroadcast> => {
  const [row] = await db
    .update(campusBroadcasts)
    .set({
      status: "sent",
      sentAt: new Date(),
      recipientCount,
      updatedAt: new Date(),
    })
    .where(eq(campusBroadcasts.id, id))
    .returning();
  if (!row) throw notFound("Broadcast");
  return row;
};

export const markBroadcastFailedService = async (
  id: string
): Promise<TSelectCampusBroadcast> => {
  const [row] = await db
    .update(campusBroadcasts)
    .set({ status: "failed", updatedAt: new Date() })
    .where(eq(campusBroadcasts.id, id))
    .returning();
  if (!row) throw notFound("Broadcast");
  return row;
};

/* =========================================================
   6. SPONSORED CHALLENGES
   ========================================================= */

export const createSponsoredChallengeService = async (
  data: TInsertSponsoredChallenge
): Promise<TSelectSponsoredChallenge> => {
  const [row] = await db.insert(sponsoredChallenges).values(data).returning();
  if (!row)
    throw new ServiceError("Failed to create challenge", "DB_ERROR", 500);
  return row;
};

export const getSponsoredChallengeByIdService = (id: string) =>
  db.query.sponsoredChallenges.findFirst({
    where: eq(sponsoredChallenges.id, id),
    with: { entries: true },
  });

export const listSponsoredChallengesService = (opts?: {
  campusId?: string;
  brandId?: string;
  status?: TInsertSponsoredChallenge["status"];
}) => {
  const conds = [];
  if (opts?.campusId)
    conds.push(eq(sponsoredChallenges.campusId, opts.campusId));
  if (opts?.brandId) conds.push(eq(sponsoredChallenges.brandId, opts.brandId));
  if (opts?.status) conds.push(eq(sponsoredChallenges.status, opts.status));
  return db.query.sponsoredChallenges.findMany({
    where: conds.length ? and(...conds) : undefined,
    orderBy: [desc(sponsoredChallenges.createdAt)],
  });
};

export const updateSponsoredChallengeStatusService = async (
  id: string,
  status: TInsertSponsoredChallenge["status"]
): Promise<TSelectSponsoredChallenge> => {
  const [row] = await db
    .update(sponsoredChallenges)
    .set({ status, updatedAt: new Date() })
    .where(eq(sponsoredChallenges.id, id))
    .returning();
  if (!row) throw notFound("Sponsored challenge");
  return row;
};

export const listOpenChallengesForCampusService = (campusId: string) => {
  const now = new Date();
  return db.query.sponsoredChallenges.findMany({
    where: and(
      eq(sponsoredChallenges.campusId, campusId),
      eq(sponsoredChallenges.status, "open"),
      lte(sponsoredChallenges.startsAt, now),
      gte(sponsoredChallenges.endsAt, now)
    ),
    orderBy: [desc(sponsoredChallenges.createdAt)],
  });
};

export const closeChallengeService = async (id: string) =>
  updateSponsoredChallengeStatusService(id, "closed");

export const judgeChallengeService = async (id: string) =>
  updateSponsoredChallengeStatusService(id, "judging");

/* =========================================================
   7. CHALLENGE ENTRIES
   ========================================================= */

export const createChallengeEntryService = async (
  data: TInsertChallengeEntry
): Promise<TSelectChallengeEntry> => {
  try {
    const [row] = await db.insert(challengeEntries).values(data).returning();
    if (!row)
      throw new ServiceError("Failed to create entry", "DB_ERROR", 500);
    return row;
  } catch (err) {
    if (isUniqueViolation(err))
      throw new ServiceError(
        "You have already entered this challenge",
        "CONFLICT",
        409
      );
    throw err;
  }
};

export const getChallengeEntryByIdService = (id: string) =>
  db.query.challengeEntries.findFirst({
    where: eq(challengeEntries.id, id),
    with: { challenge: true, user: true, project: true },
  });

export const listEntriesByChallengeService = (challengeId: string) =>
  db.query.challengeEntries.findMany({
    where: eq(challengeEntries.challengeId, challengeId),
    orderBy: [desc(challengeEntries.score), desc(challengeEntries.createdAt)],
    with: { user: true, project: true },
  });

export const listEntriesByUserService = (userId: string) =>
  db.query.challengeEntries.findMany({
    where: eq(challengeEntries.userId, userId),
    orderBy: [desc(challengeEntries.createdAt)],
    with: { challenge: true },
  });

export const updateChallengeEntryStatusService = async (
  id: string,
  status: TInsertChallengeEntry["status"],
  score?: number
): Promise<TSelectChallengeEntry> => {
  const [row] = await db
    .update(challengeEntries)
    .set({ status, score: score ?? undefined, updatedAt: new Date() })
    .where(eq(challengeEntries.id, id))
    .returning();
  if (!row) throw notFound("Challenge entry");
  return row;
};

export const shortlistChallengeEntryService = async (id: string) =>
  updateChallengeEntryStatusService(id, "shortlisted");

export const markChallengeWinnerService = async (
  id: string,
  score?: number
) => updateChallengeEntryStatusService(id, "winner", score);