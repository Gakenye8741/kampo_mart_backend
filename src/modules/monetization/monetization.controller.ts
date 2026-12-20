// src/controllers/monetization.controller.ts

import { RequestHandler } from "express";
import {
  createSubscriptionPlanService,
  getSubscriptionPlanByIdService,
  getSubscriptionPlanByCodeService,
  listSubscriptionPlansService,
  updateSubscriptionPlanService,
  deactivateSubscriptionPlanService,
  createSubscriptionService,
  getSubscriptionByIdService,
  getActiveSubscriptionForUserService,
  listUserSubscriptionsService,
  renewSubscriptionService,
  cancelSubscriptionService,
  markSubscriptionPastDueService,
  expireSubscriptionService,
  createBoostService,
  getBoostByIdService,
  listBoostsByUserService,
  listBoostsByTargetService,
  activateBoostService,
  cancelBoostService,
  expireEndedBoostsService,
  createAdvertisementService,
  getAdvertisementByIdService,
  getAdvertisementWithTargetingService,
  listAdvertisementsService,
  listMyAdvertisementsService,
  updateOwnAdvertisementService,
  updateAdvertisementService,
  cancelOwnAdvertisementService,
  updateAdvertisementStatusService,
  recordAdImpressionService,
  recordAdClickService,
  getActiveAdsForCampusService,
  getAdvertiserStatsService,
  expireEndedAdvertisementsService,
  createBroadcastService,
  getBroadcastByIdService,
  listBroadcastsByCampusService,
  listBroadcastsBySenderService,
  scheduleBroadcastService,
  markBroadcastSentService,
  markBroadcastFailedService,
  createSponsoredChallengeService,
  getSponsoredChallengeByIdService,
  listSponsoredChallengesService,
  updateSponsoredChallengeStatusService,
  listOpenChallengesForCampusService,
  closeChallengeService,
  judgeChallengeService,
  createChallengeEntryService,
  getChallengeEntryByIdService,
  listEntriesByChallengeService,
  listEntriesByUserService,
  updateChallengeEntryStatusService,
  shortlistChallengeEntryService,
  markChallengeWinnerService,
} from "./monetization.service";
import {
  createSubscriptionPlanValidator,
  updateSubscriptionPlanValidator,
  listSubscriptionPlansValidator,
  createSubscriptionValidator,
  renewSubscriptionValidator,
  cancelSubscriptionValidator,
  createBoostValidator,
  activateBoostValidator,
  createAdvertisementValidator,
  updateOwnAdvertisementValidator,
  updateAdvertisementValidator,
  updateAdvertisementStatusValidator,
  getActiveAdsForCampusValidator,
  listAdvertisementsValidator,
  listMyAdvertisementsValidator,
  createBroadcastValidator,
  scheduleBroadcastValidator,
  markBroadcastSentValidator,
  listBroadcastsValidator,
  createSponsoredChallengeValidator,
  updateSponsoredChallengeStatusValidator,
  listSponsoredChallengesValidator,
  createChallengeEntryValidator,
  updateChallengeEntryStatusValidator,
  markChallengeWinnerValidator,
} from "../../validators/monetization.validator";
import { ServiceError } from "../services/errors";

/* =========================================================
   UTILS
   ========================================================= */

const param = (v: string | string[] | undefined): string => {
  if (Array.isArray(v)) return v[0] ?? "";
  return v ?? "";
};

/** Map ServiceError → HTTP; anything else → 500 */
const sendError = (res: any, err: unknown): void => {
  if (err instanceof ServiceError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code });
    return;
  }
  console.error("[MONETIZATION UNHANDLED]", err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
};

const badRequest = (res: any, issues: unknown): void => {
  res.status(400).json({ error: issues });
};

/* =========================================================
   1. SUBSCRIPTION PLANS
   ========================================================= */

export const createSubscriptionPlan: RequestHandler = async (req, res) => {
  try {
    const parsed = createSubscriptionPlanValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const plan = await createSubscriptionPlanService(parsed.data);
    return void res.status(201).json({
      message: "Subscription plan created.",
      plan,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getSubscriptionPlanById: RequestHandler = async (req, res) => {
  try {
    const plan = await getSubscriptionPlanByIdService(param(req.params.id));
    if (!plan) return void res.status(404).json({ error: "Plan not found." });
    return void res.status(200).json({ message: "Plan fetched.", plan });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getSubscriptionPlanByCode: RequestHandler = async (req, res) => {
  try {
    const plan = await getSubscriptionPlanByCodeService(param(req.params.code));
    if (!plan) return void res.status(404).json({ error: "Plan not found." });
    return void res.status(200).json({ message: "Plan fetched.", plan });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listSubscriptionPlans: RequestHandler = async (req, res) => {
  try {
    const parsed = listSubscriptionPlansValidator.safeParse(req.query);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const plans = await listSubscriptionPlansService(parsed.data);
    return void res.status(200).json({
      message: "Plans fetched.",
      count: plans.length,
      plans,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateSubscriptionPlan: RequestHandler = async (req, res) => {
  try {
    const parsed = updateSubscriptionPlanValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const plan = await updateSubscriptionPlanService(
      param(req.params.id),
      parsed.data
    );
    return void res.status(200).json({
      message: "Plan updated.",
      plan,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deactivateSubscriptionPlan: RequestHandler = async (req, res) => {
  try {
    const plan = await deactivateSubscriptionPlanService(param(req.params.id));
    return void res.status(200).json({
      message: "Plan deactivated.",
      plan,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   2. SUBSCRIPTIONS
   ========================================================= */

export const createSubscription: RequestHandler = async (req, res) => {
  try {
    const parsed = createSubscriptionValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const subscription = await createSubscriptionService(parsed.data);
    return void res.status(201).json({
      message: "Subscription created.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getSubscriptionById: RequestHandler = async (req, res) => {
  try {
    const subscription = await getSubscriptionByIdService(param(req.params.id));
    if (!subscription)
      return void res.status(404).json({ error: "Subscription not found." });
    return void res.status(200).json({
      message: "Subscription fetched.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMyActiveSubscription: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const subscription = await getActiveSubscriptionForUserService(authUser.id);
    if (!subscription) {
      return void res
        .status(200)
        .json({ message: "No active subscription.", subscription: null });
    }
    return void res.status(200).json({
      message: "Active subscription fetched.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listMySubscriptions: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const subscriptions = await listUserSubscriptionsService(authUser.id);
    return void res.status(200).json({
      message: "Subscriptions fetched.",
      count: subscriptions.length,
      subscriptions,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const renewSubscription: RequestHandler = async (req, res) => {
  try {
    const parsed = renewSubscriptionValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const subscription = await renewSubscriptionService(
      param(req.params.id),
      parsed.data.intervalDays
    );
    return void res.status(200).json({
      message: "Subscription renewed.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const cancelSubscription: RequestHandler = async (req, res) => {
  try {
    const parsed = cancelSubscriptionValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const subscription = await cancelSubscriptionService(
      param(req.params.id),
      parsed.data.atPeriodEnd
    );
    return void res.status(200).json({
      message: parsed.data.atPeriodEnd
        ? "Subscription will cancel at period end."
        : "Subscription cancelled immediately.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const markSubscriptionPastDue: RequestHandler = async (req, res) => {
  try {
    const subscription = await markSubscriptionPastDueService(
      param(req.params.id)
    );
    return void res.status(200).json({
      message: "Subscription marked past due.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const expireSubscription: RequestHandler = async (req, res) => {
  try {
    const subscription = await expireSubscriptionService(param(req.params.id));
    return void res.status(200).json({
      message: "Subscription expired.",
      subscription,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   3. BOOSTS
   ========================================================= */

export const createBoost: RequestHandler = async (req, res) => {
  try {
    const parsed = createBoostValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const boost = await createBoostService(parsed.data);
    return void res.status(201).json({ message: "Boost created.", boost });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getBoostById: RequestHandler = async (req, res) => {
  try {
    const boost = await getBoostByIdService(param(req.params.id));
    if (!boost) return void res.status(404).json({ error: "Boost not found." });
    return void res.status(200).json({ message: "Boost fetched.", boost });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listMyBoosts: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const boosts = await listBoostsByUserService(authUser.id);
    return void res.status(200).json({
      message: "Boosts fetched.",
      count: boosts.length,
      boosts,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listBoostsByTarget: RequestHandler = async (req, res) => {
  try {
    const targetType = param(req.params.targetType);
    const targetId = param(req.params.targetId);
    const boosts = await listBoostsByTargetService(targetType as any, targetId);
    return void res.status(200).json({
      message: "Boosts fetched.",
      count: boosts.length,
      boosts,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const activateBoost: RequestHandler = async (req, res) => {
  try {
    const parsed = activateBoostValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const boost = await activateBoostService(
      param(req.params.id),
      parsed.data.startsAt,
      parsed.data.endsAt
    );
    return void res.status(200).json({ message: "Boost activated.", boost });
  } catch (err) {
    return sendError(res, err);
  }
};

export const cancelBoost: RequestHandler = async (req, res) => {
  try {
    const boost = await cancelBoostService(param(req.params.id));
    return void res.status(200).json({ message: "Boost cancelled.", boost });
  } catch (err) {
    return sendError(res, err);
  }
};

export const expireEndedBoosts: RequestHandler = async (_req, res) => {
  try {
    const count = await expireEndedBoostsService();
    return void res.status(200).json({
      message: `Expired ${count} boost(s).`,
      count,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   4. ADVERTISEMENTS
   ========================================================= */

export const createAdvertisement: RequestHandler = async (req, res) => {
  try {
    const parsed = createAdvertisementValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const advertisement = await createAdvertisementService(parsed.data);
    return void res.status(201).json({
      message: "Advertisement created.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getAdvertisementById: RequestHandler = async (req, res) => {
  try {
    const advertisement = await getAdvertisementByIdService(
      param(req.params.id)
    );
    if (!advertisement)
      return void res.status(404).json({ error: "Advertisement not found." });
    return void res.status(200).json({
      message: "Advertisement fetched.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** Ad + advertiser + targeted campuses (for admin review screens). */
export const getAdvertisementWithTargeting: RequestHandler = async (
  req,
  res
) => {
  try {
    const advertisement = await getAdvertisementWithTargetingService(
      param(req.params.id)
    );
    return void res.status(200).json({
      message: "Advertisement with targeting fetched.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listAdvertisements: RequestHandler = async (req, res) => {
  try {
    const parsed = listAdvertisementsValidator.safeParse(req.query);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const advertisements = await listAdvertisementsService(parsed.data);
    return void res.status(200).json({
      message: "Advertisements fetched.",
      count: advertisements.length,
      advertisements,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** GET /ads/me — the authenticated advertiser's own ads, every status. */
export const listMyAdvertisements: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const parsed = listMyAdvertisementsValidator.safeParse(req.query);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const advertisements = await listMyAdvertisementsService(
      authUser.id,
      parsed.data
    );
    return void res.status(200).json({
      message: "Advertisements fetched.",
      count: advertisements.length,
      advertisements,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** PATCH /ads/:id — owner edits their own ad. */
export const updateOwnAdvertisement: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const parsed = updateOwnAdvertisementValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const advertisement = await updateOwnAdvertisementService(
      param(req.params.id),
      authUser.id,
      parsed.data
    );
    return void res.status(200).json({
      message: "Advertisement updated.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** PATCH /ads/:id/admin — admin edits any field of any ad. */
export const updateAdvertisement: RequestHandler = async (req, res) => {
  try {
    const parsed = updateAdvertisementValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const advertisement = await updateAdvertisementService(
      param(req.params.id),
      parsed.data
    );
    return void res.status(200).json({
      message: "Advertisement updated.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** DELETE /ads/:id — owner cancels their own ad. */
export const cancelOwnAdvertisement: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const advertisement = await cancelOwnAdvertisementService(
      param(req.params.id),
      authUser.id
    );
    return void res.status(200).json({
      message: "Advertisement cancelled.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateAdvertisementStatus: RequestHandler = async (req, res) => {
  try {
    const parsed = updateAdvertisementStatusValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const advertisement = await updateAdvertisementStatusService(
      param(req.params.id),
      parsed.data.status
    );
    return void res.status(200).json({
      message: "Advertisement status updated.",
      advertisement,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordAdImpression: RequestHandler = async (req, res) => {
  try {
    await recordAdImpressionService(param(req.params.id));
    return void res.status(200).json({ message: "Impression recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordAdClick: RequestHandler = async (req, res) => {
  try {
    await recordAdClickService(param(req.params.id));
    return void res.status(200).json({ message: "Click recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getActiveAdsForCampus: RequestHandler = async (req, res) => {
  try {
    const parsed = getActiveAdsForCampusValidator.safeParse(req.query);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const ads = await getActiveAdsForCampusService(
      parsed.data.campusId,
      parsed.data.placement
    );
    return void res.status(200).json({
      message: "Active ads fetched.",
      count: ads.length,
      ads,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** GET /ads/me/stats — totals for the owner's dashboard. */
export const getAdvertiserStats: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const stats = await getAdvertiserStatsService(authUser.id);
    return void res.status(200).json({
      message: "Advertiser stats fetched.",
      stats,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/** Cron: mark active ads whose end date has passed as expired. */
export const expireEndedAdvertisements: RequestHandler = async (_req, res) => {
  try {
    const count = await expireEndedAdvertisementsService();
    return void res.status(200).json({
      message: `Expired ${count} advertisement(s).`,
      count,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   5. CAMPUS BROADCASTS
   ========================================================= */

export const createBroadcast: RequestHandler = async (req, res) => {
  try {
    const parsed = createBroadcastValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const broadcast = await createBroadcastService(parsed.data);
    return void res.status(201).json({
      message: "Broadcast created.",
      broadcast,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getBroadcastById: RequestHandler = async (req, res) => {
  try {
    const broadcast = await getBroadcastByIdService(param(req.params.id));
    if (!broadcast)
      return void res.status(404).json({ error: "Broadcast not found." });
    return void res.status(200).json({
      message: "Broadcast fetched.",
      broadcast,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listBroadcastsByCampus: RequestHandler = async (req, res) => {
  try {
    const parsed = listBroadcastsValidator.safeParse({
      campusId: param(req.params.campusId),
      status: req.query.status,
    });
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const broadcasts = await listBroadcastsByCampusService(
      parsed.data.campusId,
      { status: parsed.data.status }
    );
    return void res.status(200).json({
      message: "Broadcasts fetched.",
      count: broadcasts.length,
      broadcasts,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listMyBroadcasts: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const broadcasts = await listBroadcastsBySenderService(authUser.id);
    return void res.status(200).json({
      message: "Broadcasts fetched.",
      count: broadcasts.length,
      broadcasts,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const scheduleBroadcast: RequestHandler = async (req, res) => {
  try {
    const parsed = scheduleBroadcastValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const broadcast = await scheduleBroadcastService(
      param(req.params.id),
      parsed.data.scheduledAt
    );
    return void res.status(200).json({
      message: "Broadcast scheduled.",
      broadcast,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const markBroadcastSent: RequestHandler = async (req, res) => {
  try {
    const parsed = markBroadcastSentValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const broadcast = await markBroadcastSentService(
      param(req.params.id),
      parsed.data.recipientCount
    );
    return void res.status(200).json({
      message: "Broadcast marked as sent.",
      broadcast,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const markBroadcastFailed: RequestHandler = async (req, res) => {
  try {
    const broadcast = await markBroadcastFailedService(param(req.params.id));
    return void res.status(200).json({
      message: "Broadcast marked as failed.",
      broadcast,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   6. SPONSORED CHALLENGES
   ========================================================= */

export const createSponsoredChallenge: RequestHandler = async (req, res) => {
  try {
    const parsed = createSponsoredChallengeValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const challenge = await createSponsoredChallengeService(parsed.data);
    return void res.status(201).json({
      message: "Challenge created.",
      challenge,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getSponsoredChallengeById: RequestHandler = async (req, res) => {
  try {
    const challenge = await getSponsoredChallengeByIdService(
      param(req.params.id)
    );
    if (!challenge)
      return void res.status(404).json({ error: "Challenge not found." });
    return void res.status(200).json({
      message: "Challenge fetched.",
      challenge,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listSponsoredChallenges: RequestHandler = async (req, res) => {
  try {
    const parsed = listSponsoredChallengesValidator.safeParse(req.query);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const challenges = await listSponsoredChallengesService(parsed.data);
    return void res.status(200).json({
      message: "Challenges fetched.",
      count: challenges.length,
      challenges,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateSponsoredChallengeStatus: RequestHandler = async (
  req,
  res
) => {
  try {
    const parsed = updateSponsoredChallengeStatusValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const challenge = await updateSponsoredChallengeStatusService(
      param(req.params.id),
      parsed.data.status
    );
    return void res.status(200).json({
      message: "Challenge status updated.",
      challenge,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listOpenChallengesForCampus: RequestHandler = async (req, res) => {
  try {
    const challenges = await listOpenChallengesForCampusService(
      param(req.params.campusId)
    );
    return void res.status(200).json({
      message: "Open challenges fetched.",
      count: challenges.length,
      challenges,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const closeChallenge: RequestHandler = async (req, res) => {
  try {
    const challenge = await closeChallengeService(param(req.params.id));
    return void res.status(200).json({
      message: "Challenge closed.",
      challenge,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const judgeChallenge: RequestHandler = async (req, res) => {
  try {
    const challenge = await judgeChallengeService(param(req.params.id));
    return void res.status(200).json({
      message: "Challenge moved to judging.",
      challenge,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   7. CHALLENGE ENTRIES
   ========================================================= */

export const createChallengeEntry: RequestHandler = async (req, res) => {
  try {
    const parsed = createChallengeEntryValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const entry = await createChallengeEntryService(parsed.data);
    return void res.status(201).json({
      message: "Entry submitted.",
      entry,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getChallengeEntryById: RequestHandler = async (req, res) => {
  try {
    const entry = await getChallengeEntryByIdService(param(req.params.id));
    if (!entry) return void res.status(404).json({ error: "Entry not found." });
    return void res.status(200).json({ message: "Entry fetched.", entry });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listEntriesByChallenge: RequestHandler = async (req, res) => {
  try {
    const entries = await listEntriesByChallengeService(
      param(req.params.challengeId)
    );
    return void res.status(200).json({
      message: "Entries fetched.",
      count: entries.length,
      entries,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listMyChallengeEntries: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as any).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const entries = await listEntriesByUserService(authUser.id);
    return void res.status(200).json({
      message: "Entries fetched.",
      count: entries.length,
      entries,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateChallengeEntryStatus: RequestHandler = async (req, res) => {
  try {
    const parsed = updateChallengeEntryStatusValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const entry = await updateChallengeEntryStatusService(
      param(req.params.id),
      parsed.data.status,
      parsed.data.score
    );
    return void res.status(200).json({
      message: "Entry status updated.",
      entry,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const shortlistChallengeEntry: RequestHandler = async (req, res) => {
  try {
    const entry = await shortlistChallengeEntryService(param(req.params.id));
    return void res.status(200).json({
      message: "Entry shortlisted.",
      entry,
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const markChallengeWinner: RequestHandler = async (req, res) => {
  try {
    const parsed = markChallengeWinnerValidator.safeParse(req.body);
    if (!parsed.success) return badRequest(res, parsed.error.issues);

    const entry = await markChallengeWinnerService(
      param(req.params.id),
      parsed.data.score
    );
    return void res.status(200).json({
      message: "Entry marked as winner.",
      entry,
    });
  } catch (err) {
    return sendError(res, err);
  }
};