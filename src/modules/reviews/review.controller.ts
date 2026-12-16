// src/services/review/review.controller.ts

import { RequestHandler, Request, Response } from "express";
import {
  ReviewError,
  resolveRevieweeIdService,
  hasUserReviewedService,
  hasCompletedTradeService,
  createReviewService,
  getReviewByIdService,
  getReviewsByTargetService,
  getReviewsForUserService,
  getReviewsByReviewerService,
  getReviewsByStatusService,
  getRatingSummaryService,
  updateReviewService,
  deleteReviewService,
  setReviewStatusService,
  bulkSetReviewStatusService,
  getRepliesByReviewService,
  createReplyService,
  updateReplyService,
  deleteReplyService,
  recalcUserRatingService,
  type ReviewTarget,
} from "./review.service";
import {
  REVIEW_TARGET_KEYS,
  createReviewValidator,
  updateReviewValidator,
  setReviewStatusValidator,
  bulkSetReviewStatusValidator,
  createReplyValidator,
  updateReplyValidator,
  reviewIdParamValidator,
  replyIdParamValidator,
  reviewReplyParamValidator,
  userIdParamValidator,
  listOptionsValidator,
  reviewTargetQueryValidator,
  reviewStatusQueryValidator,
} from "../../validators/review.validator";

/* =========================================================
   UTILS
   ========================================================= */

type AuthUser = { id: string; role?: string };

const getAuthUser = (req: Request): AuthUser | undefined =>
  (req as Request & { user?: AuthUser }).user;

/** Map ReviewError → HTTP; anything else → 500 */
const sendError = (res: Response, err: unknown): void => {
  if (err instanceof ReviewError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code });
    return;
  }
  console.error("[REVIEW UNHANDLED]", err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
};

/** Turns validated input into the single-key ReviewTarget the service expects. */
const pickTarget = (
  data: Partial<Record<(typeof REVIEW_TARGET_KEYS)[number], string>>
): ReviewTarget => {
  const key = REVIEW_TARGET_KEYS.find((k) => data[k]);
  if (!key) throw new ReviewError("A review target is required", "INVALID_TARGET", 400);
  return { [key]: data[key] } as ReviewTarget;
};

/** Public-safe user shape (never leaks passwordHash, phone or email) */
const publicAuthor = (u: any) =>
  u ? { id: u.id, fullName: u.fullName, avatarUrl: u.avatarUrl } : undefined;

/** Replaces the full user rows returned by the service with safe ones. */
const publicReview = (r: any) => ({
  ...r,
  ...(r.reviewer && { reviewer: publicAuthor(r.reviewer) }),
  ...(r.reviewee && { reviewee: publicAuthor(r.reviewee) }),
});

/**
 * Published reviews are visible to everyone. Hidden ones only to the two
 * parties and admins. Removed ones only to admins.
 */
const canView = (
  review: { status: string | null; reviewerId: string; revieweeId: string },
  user?: AuthUser
): boolean => {
  if (review.status === "published" || user?.role === "admin") return true;
  if (review.status === "removed" || !user) return false;
  return user.id === review.reviewerId || user.id === review.revieweeId;
};

const notFound = () => new ReviewError("Review not found", "REVIEW_NOT_FOUND", 404);

/* =========================================================
   CREATE REVIEW  (auth required)
   ========================================================= */

export const createReview: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const parsed = createReviewValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { rating, title, body } = parsed.data;
    const target = pickTarget(parsed.data);

    // Never trust the client for these three values
    const revieweeId = await resolveRevieweeIdService(target);

    if (revieweeId === authUser.id) {
      throw new ReviewError("You cannot review yourself", "SELF_REVIEW", 400);
    }
    if (await hasUserReviewedService(authUser.id, target)) {
      throw new ReviewError("You have already reviewed this item", "REVIEW_EXISTS", 409);
    }

    const isVerifiedPurchase =
      "listingId" in target
        ? await hasCompletedTradeService(authUser.id, target.listingId)
        : false;

    const review = await createReviewService({
      ...target,
      reviewerId: authUser.id,
      revieweeId,
      rating,
      title: title ?? null,
      body: body ?? null,
      isVerifiedPurchase,
    });

    return void res.status(201).json({ message: "Review posted. ⭐", review });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   READ
   ========================================================= */

/** Public: ?listingId=…&limit=…&offset=… */
export const getReviewsByTarget: RequestHandler = async (req, res) => {
  try {
    const parsed = reviewTargetQueryValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { limit, offset } = parsed.data;
    const list = await getReviewsByTargetService(pickTarget(parsed.data), { limit, offset });

    return void res.status(200).json({ reviews: list.map(publicReview) });
  } catch (err) {
    return sendError(res, err);
  }
};

/** Public: average, count and star distribution. */
export const getRatingSummary: RequestHandler = async (req, res) => {
  try {
    const parsed = reviewTargetQueryValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const summary = await getRatingSummaryService(pickTarget(parsed.data));
    return void res.status(200).json({ summary });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getReviewById: RequestHandler = async (req, res) => {
  try {
    const params = reviewIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const review = await getReviewByIdService(params.data.id);
    if (!review || !canView(review, getAuthUser(req))) throw notFound();

    return void res.status(200).json({ review: publicReview(review) });
  } catch (err) {
    return sendError(res, err);
  }
};

/** Public: reviews a user has received. */
export const getReviewsForUser: RequestHandler = async (req, res) => {
  try {
    const params = userIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const query = listOptionsValidator.safeParse(req.query);
    if (!query.success) return void res.status(400).json({ error: query.error.issues });

    const list = await getReviewsForUserService(params.data.userId, query.data);
    return void res.status(200).json({ reviews: list.map(publicReview) });
  } catch (err) {
    return sendError(res, err);
  }
};

/** Auth: reviews I have written. */
export const getMyReviews: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const query = listOptionsValidator.safeParse(req.query);
    if (!query.success) return void res.status(400).json({ error: query.error.issues });

    const list = await getReviewsByReviewerService(authUser.id, query.data);
    return void res.status(200).json({ reviews: list });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   UPDATE / DELETE  (author only)
   ========================================================= */

export const updateReview: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const params = reviewIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const parsed = updateReviewValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    // A removed review can no longer be edited
    const existing = await getReviewByIdService(params.data.id);
    if (!existing || existing.status === "removed") throw notFound();

    const review = await updateReviewService(params.data.id, authUser.id, parsed.data);
    return void res.status(200).json({ message: "Review updated. ✅", review });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteReview: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const params = reviewIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    await deleteReviewService(params.data.id, authUser.id);
    return void res.status(200).json({ message: "Review deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   REPLIES
   ========================================================= */

export const getReplies: RequestHandler = async (req, res) => {
  try {
    const params = reviewReplyParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const review = await getReviewByIdService(params.data.reviewId);
    if (!review || !canView(review, getAuthUser(req))) throw notFound();

    const replies = await getRepliesByReviewService(params.data.reviewId);
    return void res.status(200).json({ replies });
  } catch (err) {
    return sendError(res, err);
  }
};

export const createReply: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const params = reviewReplyParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const parsed = createReplyValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const reply = await createReplyService({
      reviewId: params.data.reviewId,
      userId: authUser.id,
      body: parsed.data.body,
    });
    return void res.status(201).json({ message: "Reply posted. ✅", reply });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateReply: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const params = replyIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const parsed = updateReplyValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const reply = await updateReplyService(params.data.id, authUser.id, parsed.data.body);
    return void res.status(200).json({ message: "Reply updated. ✅", reply });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteReply: RequestHandler = async (req, res) => {
  try {
    const authUser = getAuthUser(req);
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const params = replyIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    await deleteReplyService(params.data.id, authUser.id, authUser.role === "admin");
    return void res.status(200).json({ message: "Reply deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   ADMIN  (must be mounted behind requireRole("admin"))
   ========================================================= */

export const getReviewsByStatus: RequestHandler = async (req, res) => {
  try {
    const parsed = reviewStatusQueryValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { status, limit, offset } = parsed.data;
    const list = await getReviewsByStatusService(status, { limit, offset });
    return void res.status(200).json({ reviews: list });
  } catch (err) {
    return sendError(res, err);
  }
};

export const setReviewStatus: RequestHandler = async (req, res) => {
  try {
    const params = reviewIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    const parsed = setReviewStatusValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const review = await setReviewStatusService(params.data.id, parsed.data.status);
    return void res.status(200).json({ message: "Review status updated.", review });
  } catch (err) {
    return sendError(res, err);
  }
};

export const bulkSetReviewStatus: RequestHandler = async (req, res) => {
  try {
    const parsed = bulkSetReviewStatusValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const updated = await bulkSetReviewStatusService(parsed.data.ids, parsed.data.status);
    return void res.status(200).json({ message: `${updated} review(s) updated.`, updated });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recalcUserRating: RequestHandler = async (req, res) => {
  try {
    const params = userIdParamValidator.safeParse(req.params);
    if (!params.success) return void res.status(400).json({ error: params.error.issues });

    await recalcUserRatingService(params.data.userId);
    return void res.status(200).json({ message: "User rating recalculated." });
  } catch (err) {
    return sendError(res, err);
  }
};