// src/services/monetization.service.ts
import db from "../../drizzle/db";
import { eq, and, desc, asc, lte, gte, sql } from "drizzle-orm";
import {
  subscriptionPlans,
  subscriptions,
  boosts,
  advertisements,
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
   ========================================================= */

export const createAdvertisementService = async (
  data: TInsertAdvertisement
): Promise<TSelectAdvertisement> => {
  const [row] = await db.insert(advertisements).values(data).returning();
  if (!row)
    throw new ServiceError("Failed to create advertisement", "DB_ERROR", 500);
  return row;
};

export const getAdvertisementByIdService = (id: string) =>
  db.query.advertisements.findFirst({ where: eq(advertisements.id, id) });

export const listAdvertisementsService = (opts?: {
  advertiserId?: string;
  campusId?: string;
  placement?: TSelectAdvertisement["placement"];
  status?: TSelectAdvertisement["status"];
}) => {
  const conds = [];
  if (opts?.advertiserId)
    conds.push(eq(advertisements.advertiserId, opts.advertiserId));
  if (opts?.campusId) conds.push(eq(advertisements.campusId, opts.campusId));
  if (opts?.placement) conds.push(eq(advertisements.placement, opts.placement));
  if (opts?.status) conds.push(eq(advertisements.status, opts.status));
  return db.query.advertisements.findMany({
    where: conds.length ? and(...conds) : undefined,
    orderBy: [desc(advertisements.createdAt)],
  });
};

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

export const getActiveAdsForCampusService = (
  campusId: string,
  placement: TSelectAdvertisement["placement"]
) => {
  const now = new Date();
  return db.query.advertisements.findMany({
    where: and(
      eq(advertisements.campusId, campusId),
      eq(advertisements.placement, placement),
      eq(advertisements.status, "active"),
      lte(advertisements.startsAt, now),
      gte(advertisements.endsAt, now)
    ),
    orderBy: [desc(advertisements.createdAt)],
  });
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