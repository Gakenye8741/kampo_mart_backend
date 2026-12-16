// src/services/review/review.routes.ts

import { Router } from "express";
import {
  createReview,
  getReviewsByTarget,
  getRatingSummary,
  getReviewById,
  getReviewsForUser,
  getMyReviews,
  updateReview,
  deleteReview,
  getReplies,
  createReply,
  updateReply,
  deleteReply,
  getReviewsByStatus,
  setReviewStatus,
  bulkSetReviewStatus,
  recalcUserRating,
} from "./review.controller";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";

const reviewRouter = Router();

/* =========================================================
   NOTE: fixed paths must stay ABOVE "/:id", otherwise Express
   reads "me" or "summary" as a review ID.
   ========================================================= */

/* =========================================================
   PUBLIC  (no session required)
   ========================================================= */

// ?listingId=… (or serviceId, hostelId, brandId, businessId, productId)
reviewRouter.get("/", getReviewsByTarget);
reviewRouter.get("/summary", getRatingSummary);

// Reviews a user has received
reviewRouter.get("/user/:userId", getReviewsForUser);

/* =========================================================
   AUTHENTICATED  (valid session required)
   ========================================================= */

reviewRouter.get("/me", requireAuth, getMyReviews);
reviewRouter.post("/", requireAuth, createReview);

// Edit / delete a reply
reviewRouter.patch("/replies/:id", requireAuth, updateReply);
reviewRouter.delete("/replies/:id", requireAuth, deleteReply);

/* =========================================================
   ADMIN  (session + role = admin)
   ========================================================= */

reviewRouter.get("/admin", requireAuth, requireRole("admin"), getReviewsByStatus);
reviewRouter.patch("/admin/status", requireAuth, requireRole("admin"), bulkSetReviewStatus);
reviewRouter.patch("/admin/:id/status", requireAuth, requireRole("admin"), setReviewStatus);
reviewRouter.post(
  "/admin/users/:userId/recalculate",
  requireAuth,
  requireRole("admin"),
  recalcUserRating
);

/* =========================================================
   DYNAMIC REVIEW ROUTES  (keep last)
   ========================================================= */

reviewRouter.get("/:reviewId/replies", getReplies);
reviewRouter.post("/:reviewId/replies", requireAuth, createReply);

reviewRouter.get("/:id", getReviewById);
reviewRouter.patch("/:id", requireAuth, updateReview);
reviewRouter.delete("/:id", requireAuth, deleteReview);

export default reviewRouter;