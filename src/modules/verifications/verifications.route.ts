// verifications.route.ts
import { Router } from "express";

import { adminAuth, anyAuthenticatedUser } from "../../middlewares/auth.middleware";

import {
  // ===== User Routes =====
  createVerification,
  getMyVerifications,

  // ===== Admin Routes =====
  listVerifications,
  getPendingVerifications,
  getVerificationById,
  reviewVerification,
  revokeVerification,
  expireVerification,

  // ===== Stats / Counts / Checks =====
  getPendingVerificationCounts,
  getVerificationStats,
  checkVerificationExists,
  checkMyVerificationStatus,
} from "./verification.controller";

const verificationsRouter = Router();

/*
 * ORDER MATTERS.
 * Fixed paths (/my, /admin/all, /admin/pending, /admin/stats,
 * /admin/pending/count, /admin/:id/exists) MUST be registered
 * BEFORE dynamic "/:id" routes, otherwise Express treats them
 * as IDs.
 *
 * Access levels:
 *   anyAuthenticatedUser    Any logged-in user (applies for verifications, 
 *                           views their own history).
 *   adminAuth               Administrators only (review queue, stats, etc).
 */

/* =========================================================
   USER ROUTES                    (any logged-in user)
   ========================================================= */

// Apply for a new verification (Student, Business, etc.)
verificationsRouter.post(
  "/",
  anyAuthenticatedUser,
  createVerification
);

// View my verification requests (pending, approved, rejected)
verificationsRouter.get(
  "/my",
  anyAuthenticatedUser,
  getMyVerifications
);

/* =========================================================
   ADMIN ROUTES                   (admin only)
   ========================================================= */

// Get all verification requests (can filter by status/type)
verificationsRouter.get(
  "/admin/all",
  adminAuth,
  listVerifications
);

// Get pending verification queue
verificationsRouter.get(
  "/admin/pending",
  adminAuth,
  getPendingVerifications
);

// Get pending verification count (for navbar badges)
verificationsRouter.get(
  "/admin/pending/count",
  adminAuth,
  getPendingVerificationCounts
);

// Get verification statistics (total, approved, rejected, etc.)
verificationsRouter.get(
  "/admin/stats",
  adminAuth,
  getVerificationStats
);

// Check if a verification exists
verificationsRouter.get(
  "/admin/:id/exists",
  adminAuth,
  checkVerificationExists
);

// Approve or Reject a verification request
verificationsRouter.patch(
  "/admin/:id/review",
  adminAuth,
  reviewVerification
);

// Revoke an already approved verification (removes badge)
verificationsRouter.patch(
  "/admin/:id/revoke",
  adminAuth,
  revokeVerification
);

// Mark an approved verification as expired (removes badge)
verificationsRouter.patch(
  "/admin/:id/expire",
  adminAuth,
  expireVerification
);

// Get single verification details (Admin)
verificationsRouter.get(
  "/admin/:id",
  adminAuth,
  getVerificationById
);


// View my verification requests
verificationsRouter.get("/my", anyAuthenticatedUser, getMyVerifications);

// ✅ Check if I am verified (Fast check for UI badges)
verificationsRouter.get("/status", anyAuthenticatedUser, checkMyVerificationStatus);

export default verificationsRouter;