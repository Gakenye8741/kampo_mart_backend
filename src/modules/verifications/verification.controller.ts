// verifications.controller.ts
import type { RequestHandler } from "express";
import db from "../../drizzle/db";
import { users } from "../../drizzle/schema";
import { eq } from "drizzle-orm";

import {
  createVerificationService,
  getMyVerificationsService,
  getVerificationByIdService,
  getVerificationDetailsService,
  listVerificationsService,
  getPendingVerificationsService,
  reviewVerificationService,
  revokeVerificationService,
  expireVerificationService,
  countPendingVerificationsService,
  getVerificationStatsService,
  verificationExistsService,
} from "./verifications.service";

import {
  createVerificationValidator,
  expireVerificationValidator,
  listMyVerificationsValidator,
  listVerificationsValidator,
  reviewVerificationValidator,
  revokeVerificationValidator,
  verificationIdValidator,
} from "../../validators/verifications.validator";

// Import the email functions we just created
import {
  sendVerificationSubmittedEmail,
  sendVerificationApprovedEmail,
  sendVerificationRejectedEmail,
  sendVerificationRevokedEmail,
} from "../../middlewares/mailer";

/* =========================================================
   SHARED RESPONSE HELPERS
========================================================= */

const sendSuccess = (
  res: Parameters<RequestHandler>[1],
  statusCode: number,
  message: string,
  data?: unknown
) => {
  return res.status(statusCode).json({
    success: true,
    message,
    ...(data !== undefined && { data }),
  });
};

const sendError = (
  res: Parameters<RequestHandler>[1],
  statusCode: number,
  message: string,
  errors?: unknown
) => {
  return res.status(statusCode).json({
    success: false,
    message,
    ...(errors !== undefined && { errors }),
  });
};

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred.";
};

const getServiceErrorStatus = (error: unknown): number | null => {
  if (!(error instanceof Error)) return null;
  const message = error.message;

  if (/not found/i.test(message)) return 404;
  if (/do not have permission|Only administrators/i.test(message)) return 403;
  if (/already/i.test(message)) return 409;
  if (
    /must|cannot|can only|is required|are required|at least|at most|Invalid|valid|not currently available|No .* provided/i.test(
      message
    )
  ) {
    return 400;
  }
  return null;
};

const handleControllerError = (
  res: Parameters<RequestHandler>[1],
  error: unknown,
  fallbackMessage: string
) => {
  const status = getServiceErrorStatus(error);
  if (status !== null) return sendError(res, status, getErrorMessage(error));
  return sendError(res, 500, fallbackMessage);
};

const getAuthActor = (req: Parameters<RequestHandler>[0]) => {
  const user = (req as any).user;
  if (!user?.id || !user.role) return null;
  return { id: user.id, role: user.role };
};

const UNAUTHENTICATED_MESSAGE = "You need to be signed in to do this.";

/**
 * Helper to fetch the user's email and name for notifications
 */
const getUserContactInfo = async (userId: string) => {
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { email: true, fullName: true },
  });
  return { email: user?.email ?? null, fullName: user?.fullName ?? null };
};

/* =========================================================
   USER ROUTES
========================================================= */

export const createVerification: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor) return sendError(res, 401, UNAUTHENTICATED_MESSAGE);

    const validation = createVerificationValidator.safeParse(req.body);
    if (!validation.success) {
      return sendError(
        res,
        400,
        "Please review your verification details. Some fields are invalid.",
        validation.error.flatten()
      );
    }

    const verification = await createVerificationService(actor.id, validation.data);

    // ✅ Send the "Submitted" email
    const contact = await getUserContactInfo(actor.id);
    if (contact.email) {
      await sendVerificationSubmittedEmail(
        contact.email,
        contact.fullName,
        {
          type: verification.type,
          businessName: validation.data.businessName,
          status: "pending",
        }
      ).catch((err) => console.error("Failed to send verification submitted email", err));
    }

    return sendSuccess(
      res,
      201,
      "Your verification request has been submitted successfully. We will notify you once it is reviewed.",
      { verification }
    );
  } catch (error) {
    console.error("Create verification error:", error);
    return handleControllerError(
      res,
      error,
      "Something went wrong while submitting your verification request. Please try again later."
    );
  }
};

export const getMyVerifications: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor) return sendError(res, 401, UNAUTHENTICATED_MESSAGE);

    const validation = listMyVerificationsValidator.safeParse(req.query);
    if (!validation.success) {
      return sendError(
        res,
        400,
        "Some of the filters or pagination parameters are invalid.",
        validation.error.flatten()
      );
    }

    const result = await getMyVerificationsService(actor.id, validation.data);
    const total = result.pagination.total;

    return sendSuccess(
      res,
      200,
      total > 0
        ? `You have ${total} verification request${total === 1 ? "" : "s"}.`
        : "You have not submitted any verification requests yet.",
      {
        verifications: result.data,
        count: total,
        pagination: result.pagination,
      }
    );
  } catch (error) {
    console.error("Get my verifications error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't load your verification history. Please try again later."
    );
  }
};

/* =========================================================
   ADMIN ROUTES
========================================================= */

export const listVerifications: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor || actor.role !== "admin") {
      return sendError(res, 403, "Only administrators can perform this action");
    }

    const validation = listVerificationsValidator.safeParse(req.query);
    if (!validation.success) {
      return sendError(
        res,
        400,
        "Some of the filters or pagination parameters are invalid.",
        validation.error.flatten()
      );
    }

    const result = await listVerificationsService(validation.data);
    const total = result.pagination.total;

    return sendSuccess(
      res,
      200,
      "Verification requests retrieved successfully.",
      {
        verifications: result.data,
        count: total,
        pagination: result.pagination,
      }
    );
  } catch (error) {
    console.error("List verifications error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't retrieve the verification queue. Please try again later."
    );
  }
};

export const getPendingVerifications: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor || actor.role !== "admin") {
      return sendError(res, 403, "Only administrators can perform this action");
    }

    const validation = listVerificationsValidator.safeParse(req.query);
    if (!validation.success) {
      return sendError(
        res,
        400,
        "Some of the filters or pagination parameters are invalid.",
        validation.error.flatten()
      );
    }

    const result = await getPendingVerificationsService(validation.data);
    const total = result.pagination.total;

    return sendSuccess(
      res,
      200,
      total > 0
        ? `There are ${total} verification request${total === 1 ? "" : "s"} awaiting review.`
        : "There are no pending verification requests right now.",
      {
        verifications: result.data,
        count: total,
        pagination: result.pagination,
      }
    );
  } catch (error) {
    console.error("Get pending verifications error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't load the pending verifications. Please try again later."
    );
  }
};

export const getVerificationById: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor || actor.role !== "admin") {
      return sendError(res, 403, "Only administrators can perform this action");
    }

    const validation = verificationIdValidator.safeParse(req.params);
    if (!validation.success) {
      return sendError(
        res,
        400,
        "The verification ID is invalid.",
        validation.error.flatten()
      );
    }

    const verification = await getVerificationDetailsService(validation.data.id);
    if (!verification) return sendError(res, 404, "Verification request not found.");

    return sendSuccess(res, 200, "Verification details retrieved successfully.", {
      verification,
    });
  } catch (error) {
    console.error("Get verification error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't load this verification request. Please try again later."
    );
  }
};

/**
 * Approves or rejects a verification (Admin).
 * Triggers email to the user.
 */
export const reviewVerification: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor || actor.role !== "admin") {
      return sendError(res, 403, "Only administrators can perform this action");
    }

    const paramsValidation = verificationIdValidator.safeParse(req.params);
    if (!paramsValidation.success) {
      return sendError(
        res,
        400,
        "The verification ID is invalid.",
        paramsValidation.error.flatten()
      );
    }

    const bodyValidation = reviewVerificationValidator.safeParse(req.body);
    if (!bodyValidation.success) {
      return sendError(
        res,
        400,
        "Please review the review details. Some fields are invalid.",
        bodyValidation.error.flatten()
      );
    }

    const verification = await reviewVerificationService(
      paramsValidation.data.id,
      actor.id,
      bodyValidation.data
    );

    // ✅ Send the "Approved" or "Rejected" email
    const contact = await getUserContactInfo(verification.userId);
    if (contact.email) {
      const emailData = {
        type: verification.type,
        businessName: verification.businessName,
        status: verification.status,
        rejectionReason: verification.rejectionReason,
      };

      if (verification.status === "approved") {
        await sendVerificationApprovedEmail(contact.email, contact.fullName, emailData)
          .catch((err) => console.error("Failed to send approved email", err));
      } else if (verification.status === "rejected") {
        await sendVerificationRejectedEmail(contact.email, contact.fullName, emailData)
          .catch((err) => console.error("Failed to send rejected email", err));
      }
    }

    return sendSuccess(
      res,
      200,
      verification.status === "approved"
        ? "The verification request has been approved."
        : "The verification request has been rejected.",
      { verification }
    );
  } catch (error) {
    console.error("Review verification error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't update the verification status. Please try again later."
    );
  }
};

/**
 * Revokes an approved verification (Admin).
 * Triggers email to the user.
 */
export const revokeVerification: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor || actor.role !== "admin") {
      return sendError(res, 403, "Only administrators can perform this action");
    }

    const paramsValidation = verificationIdValidator.safeParse(req.params);
    if (!paramsValidation.success) {
      return sendError(
        res,
        400,
        "The verification ID is invalid.",
        paramsValidation.error.flatten()
      );
    }

    const bodyValidation = revokeVerificationValidator.safeParse(req.body);
    if (!bodyValidation.success) {
      return sendError(
        res,
        400,
        "A reason is required to revoke a verification.",
        bodyValidation.error.flatten()
      );
    }

    const verification = await revokeVerificationService(
      paramsValidation.data.id,
      actor.id,
      bodyValidation.data.reason
    );

    // ✅ Send the "Revoked" email
    const contact = await getUserContactInfo(verification.userId);
    if (contact.email) {
      await sendVerificationRevokedEmail(contact.email, contact.fullName, {
        type: verification.type,
        businessName: verification.businessName,
        status: "rejected",
        rejectionReason: verification.rejectionReason,
      }).catch((err) => console.error("Failed to send revoked email", err));
    }

    return sendSuccess(
      res,
      200,
      "The verification has been revoked and the verified badge removed.",
      { verification }
    );
  } catch (error) {
    console.error("Revoke verification error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't revoke this verification. Please try again later."
    );
  }
};

/**
 * Expires an approved verification (Admin).
 * Triggers email to the user.
 */
export const expireVerification: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor || actor.role !== "admin") {
      return sendError(res, 403, "Only administrators can perform this action");
    }

    const paramsValidation = verificationIdValidator.safeParse(req.params);
    if (!paramsValidation.success) {
      return sendError(
        res,
        400,
        "The verification ID is invalid.",
        paramsValidation.error.flatten()
      );
    }

    const bodyValidation = expireVerificationValidator.safeParse(req.body);
    if (!bodyValidation.success) {
      return sendError(
        res,
        400,
        "Some of the details provided are invalid.",
        bodyValidation.error.flatten()
      );
    }

    const verification = await expireVerificationService(
      paramsValidation.data.id,
      bodyValidation.data.reason
    );

    // ✅ Send the "Revoked/Expired" email
    const contact = await getUserContactInfo(verification.userId);
    if (contact.email) {
      await sendVerificationRevokedEmail(contact.email, contact.fullName, {
        type: verification.type,
        businessName: verification.businessName,
        status: "expired",
        rejectionReason: verification.rejectionReason,
      }).catch((err) => console.error("Failed to send expired email", err));
    }

    return sendSuccess(
      res,
      200,
      "The verification has been marked as expired and the verified badge removed.",
      { verification }
    );
  } catch (error) {
    console.error("Expire verification error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't expire this verification. Please try again later."
    );
  }
};

/* =========================================================
   STATS / COUNTS / CHECKS
========================================================= */

export const getPendingVerificationCounts: RequestHandler = async (_req, res) => {
  try {
    const total = await countPendingVerificationsService();
    return sendSuccess(res, 200, "Pending verification count retrieved successfully.", {
      total,
    });
  } catch (error) {
    console.error("Get pending verification count error:", error);
    return sendError(res, 500, "Unable to retrieve the pending verification count.");
  }
};

export const getVerificationStats: RequestHandler = async (_req, res) => {
  try {
    const stats = await getVerificationStatsService();
    return sendSuccess(res, 200, "Verification statistics retrieved successfully.", {
      stats,
    });
  } catch (error) {
    console.error("Get verification stats error:", error);
    return sendError(res, 500, "Unable to retrieve verification statistics at this time.");
  }
};

export const checkVerificationExists: RequestHandler = async (req, res) => {
  try {
    const validation = verificationIdValidator.safeParse(req.params);
    if (!validation.success) {
      return sendError(
        res,
        400,
        "Please provide a valid verification ID.",
        validation.error.flatten()
      );
    }

    const exists = await verificationExistsService(validation.data.id);

    return sendSuccess(
      res,
      200,
      exists
        ? "The verification request exists."
        : "No verification request exists with the provided ID.",
      { exists }
    );
  } catch (error) {
    console.error("Check verification existence error:", error);
    return sendError(res, 500, "Unable to verify existence at this time.");
  }
};

// Add this to your existing imports in verifications.controller.ts
import {
  checkUserVerificationStatusService, // <-- ADD THIS
} from "./verifications.service";

// ... (rest of your controller code)

/* =========================================================
   VERIFICATION — CHECK USER STATUS (Controller)
   ========================================================= */

/**
 * Checks if the currently logged-in user is verified.
 * GET /api/verifications/status
 */
export const checkMyVerificationStatus: RequestHandler = async (req, res) => {
  try {
    const actor = getAuthActor(req);
    if (!actor) return sendError(res, 401, UNAUTHENTICATED_MESSAGE);

    const status = await checkUserVerificationStatusService(actor.id);

    return sendSuccess(
      res,
      200,
      status.isVerified
        ? "You are a verified user."
        : "You do not have an approved verification yet.",
      status
    );
  } catch (error) {
    console.error("Check my verification status error:", error);
    return handleControllerError(
      res,
      error,
      "We couldn't check your verification status. Please try again later."
    );
  }
};