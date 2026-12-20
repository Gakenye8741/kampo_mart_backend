// src/routes/monetization.routes.ts
import { Router } from "express";
import {
  // 1. Subscription plans
  createSubscriptionPlan,
  getSubscriptionPlanById,
  getSubscriptionPlanByCode,
  listSubscriptionPlans,
  updateSubscriptionPlan,
  deactivateSubscriptionPlan,

  // 2. Subscriptions
  createSubscription,
  getSubscriptionById,
  getMyActiveSubscription,
  listMySubscriptions,
  renewSubscription,
  cancelSubscription,
  markSubscriptionPastDue,
  expireSubscription,

  // 3. Boosts
  createBoost,
  getBoostById,
  listMyBoosts,
  listBoostsByTarget,
  activateBoost,
  cancelBoost,
  expireEndedBoosts,

  // 4. Advertisements
  createAdvertisement,
  getAdvertisementById,
  getAdvertisementWithTargeting,
  listAdvertisements,
  listMyAdvertisements,
  updateOwnAdvertisement,
  updateAdvertisement,
  cancelOwnAdvertisement,
  updateAdvertisementStatus,
  recordAdImpression,
  recordAdClick,
  getActiveAdsForCampus,
  getAdvertiserStats,
  expireEndedAdvertisements,

  // 5. Campus broadcasts
  createBroadcast,
  getBroadcastById,
  listBroadcastsByCampus,
  listMyBroadcasts,
  scheduleBroadcast,
  markBroadcastSent,
  markBroadcastFailed,

  // 6. Sponsored challenges
  createSponsoredChallenge,
  getSponsoredChallengeById,
  listSponsoredChallenges,
  updateSponsoredChallengeStatus,
  listOpenChallengesForCampus,
  closeChallenge,
  judgeChallenge,

  // 7. Challenge entries
  createChallengeEntry,
  getChallengeEntryById,
  listEntriesByChallenge,
  listMyChallengeEntries,
  updateChallengeEntryStatus,
  shortlistChallengeEntry,
  markChallengeWinner,
} from "./monetization.controller";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";

const monetizationRouter = Router();

/* =========================================================
   PUBLIC  (no session required)
   ========================================================= */

// Browsing plans, active ads, open challenges
monetizationRouter.get("/plans", listSubscriptionPlans);
monetizationRouter.get("/plans/:id", getSubscriptionPlanById);
monetizationRouter.get("/plans/code/:code", getSubscriptionPlanByCode);

monetizationRouter.get("/ads/active", getActiveAdsForCampus);
monetizationRouter.post("/ads/:id/impression", recordAdImpression);
monetizationRouter.post("/ads/:id/click", recordAdClick);

monetizationRouter.get(
  "/challenges/campus/:campusId/open",
  listOpenChallengesForCampus
);
monetizationRouter.get("/challenges/:id", getSponsoredChallengeById);
monetizationRouter.get(
  "/entries/challenge/:challengeId",
  listEntriesByChallenge
);

/* =========================================================
   AUTHENTICATED  (valid session required)
   ========================================================= */

/* ---- Subscriptions ---- */
monetizationRouter.post(
  "/subscriptions",
  requireAuth,
  createSubscription
);
monetizationRouter.get(
  "/subscriptions/me",
  requireAuth,
  getMyActiveSubscription
);
monetizationRouter.get(
  "/subscriptions/me/all",
  requireAuth,
  listMySubscriptions
);
monetizationRouter.get(
  "/subscriptions/:id",
  requireAuth,
  getSubscriptionById
);
monetizationRouter.post(
  "/subscriptions/:id/renew",
  requireAuth,
  renewSubscription
);
monetizationRouter.post(
  "/subscriptions/:id/cancel",
  requireAuth,
  cancelSubscription
);

/* ---- Boosts ---- */
monetizationRouter.post("/boosts", requireAuth, createBoost);
monetizationRouter.get("/boosts/me", requireAuth, listMyBoosts);
monetizationRouter.get("/boosts/:id", requireAuth, getBoostById);
monetizationRouter.post("/boosts/:id/activate", requireAuth, activateBoost);
monetizationRouter.post("/boosts/:id/cancel", requireAuth, cancelBoost);

/* ---- Advertisements (owner) ---- */
monetizationRouter.post("/ads", requireAuth, createAdvertisement);
monetizationRouter.get("/ads", requireAuth, listAdvertisements);

// Owner's own ads + stats (must come BEFORE "/ads/:id")
monetizationRouter.get("/ads/me", requireAuth, listMyAdvertisements);
monetizationRouter.get("/ads/me/stats", requireAuth, getAdvertiserStats);

monetizationRouter.get("/ads/:id", requireAuth, getAdvertisementById);
monetizationRouter.patch("/ads/:id", requireAuth, updateOwnAdvertisement);
monetizationRouter.delete("/ads/:id", requireAuth, cancelOwnAdvertisement);

/* ---- Broadcasts ---- */
monetizationRouter.post("/broadcasts", requireAuth, createBroadcast);
monetizationRouter.get(
  "/broadcasts/me",
  requireAuth,
  listMyBroadcasts
);
monetizationRouter.get(
  "/broadcasts/:id",
  requireAuth,
  getBroadcastById
);
monetizationRouter.post(
  "/broadcasts/:id/schedule",
  requireAuth,
  scheduleBroadcast
);

/* ---- Sponsored challenges ---- */
monetizationRouter.post(
  "/challenges",
  requireAuth,
  createSponsoredChallenge
);
monetizationRouter.get(
  "/challenges",
  requireAuth,
  listSponsoredChallenges
);

/* ---- Challenge entries ---- */
monetizationRouter.post("/entries", requireAuth, createChallengeEntry);
monetizationRouter.get("/entries/me", requireAuth, listMyChallengeEntries);
monetizationRouter.get("/entries/:id", requireAuth, getChallengeEntryById);

/* =========================================================
   ADMIN  (session + role = admin)
   ========================================================= */

/* ---- Subscription plans ---- */
monetizationRouter.post(
  "/plans",
  requireAuth,
  requireRole("admin"),
  createSubscriptionPlan
);
monetizationRouter.patch(
  "/plans/:id",
  requireAuth,
  requireRole("admin"),
  updateSubscriptionPlan
);
monetizationRouter.delete(
  "/plans/:id",
  requireAuth,
  requireRole("admin"),
  deactivateSubscriptionPlan
);

/* ---- Subscription admin ops ---- */
monetizationRouter.post(
  "/subscriptions/:id/past-due",
  requireAuth,
  requireRole("admin"),
  markSubscriptionPastDue
);
monetizationRouter.post(
  "/subscriptions/:id/expire",
  requireAuth,
  requireRole("admin"),
  expireSubscription
);

/* ---- Boost admin/cron ops ---- */
monetizationRouter.get(
  "/boosts/target/:targetType/:targetId",
  requireAuth,
  requireRole("admin"),
  listBoostsByTarget
);
monetizationRouter.post(
  "/boosts/expire-ended",
  requireAuth,
  requireRole("admin"),
  expireEndedBoosts
);

/* ---- Advertisement admin ops ---- */
// Ad + advertiser + targeted campuses (admin review screen)
monetizationRouter.get(
  "/ads/:id/targeting",
  requireAuth,
  requireRole("admin"),
  getAdvertisementWithTargeting
);
// Admin edits any field of any ad (price, placement, status, targeting, dates)
monetizationRouter.patch(
  "/ads/:id/admin",
  requireAuth,
  requireRole("admin"),
  updateAdvertisement
);
monetizationRouter.patch(
  "/ads/:id/status",
  requireAuth,
  requireRole("admin"),
  updateAdvertisementStatus
);
// Cron: expire ads past their end date
monetizationRouter.post(
  "/ads/expire-ended",
  requireAuth,
  requireRole("admin"),
  expireEndedAdvertisements
);

/* ---- Broadcast admin ops ---- */
monetizationRouter.get(
  "/broadcasts/campus/:campusId",
  requireAuth,
  requireRole("admin"),
  listBroadcastsByCampus
);
monetizationRouter.post(
  "/broadcasts/:id/sent",
  requireAuth,
  requireRole("admin"),
  markBroadcastSent
);
monetizationRouter.post(
  "/broadcasts/:id/failed",
  requireAuth,
  requireRole("admin"),
  markBroadcastFailed
);

/* ---- Sponsored challenge admin ops ---- */
monetizationRouter.patch(
  "/challenges/:id/status",
  requireAuth,
  requireRole("admin"),
  updateSponsoredChallengeStatus
);
monetizationRouter.post(
  "/challenges/:id/close",
  requireAuth,
  requireRole("admin"),
  closeChallenge
);
monetizationRouter.post(
  "/challenges/:id/judge",
  requireAuth,
  requireRole("admin"),
  judgeChallenge
);

/* ---- Challenge entry admin ops ---- */
monetizationRouter.patch(
  "/entries/:id/status",
  requireAuth,
  requireRole("admin"),
  updateChallengeEntryStatus
);
monetizationRouter.post(
  "/entries/:id/shortlist",
  requireAuth,
  requireRole("admin"),
  shortlistChallengeEntry
);
monetizationRouter.post(
  "/entries/:id/winner",
  requireAuth,
  requireRole("admin"),
  markChallengeWinner
);

export default monetizationRouter;