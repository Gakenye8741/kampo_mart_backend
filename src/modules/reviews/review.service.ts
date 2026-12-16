// src/services/review.service.ts
import db, { dbDirect } from "../../drizzle/db";
import { eq, and, desc, sql, inArray } from "drizzle-orm";
import {
  TSelectReview,
  TInsertReview,
  TSelectReviewReply,
  TInsertReviewReply,
  reviews,
  reviewReplies,
  users,
  listings,
  services,
  serviceProviders,
  hostels,
  brands,
  businesses,
  businessProducts,
  tradeDeals,
} from "../../drizzle/schema";

/* =========================================================
   CONSTANTS
   ========================================================= */

export const MIN_RATING = 1;
export const MAX_RATING = 5;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export type ReviewStatus = TSelectReview["status"];

export type ReviewTarget =
  | { listingId: string }
  | { serviceId: string }
  | { hostelId: string }
  | { brandId: string }
  | { businessId: string }
  | { productId: string };

export type ListOptions = {
  limit?: number;
  offset?: number;
};

type Tx = Parameters<Parameters<typeof dbDirect.transaction>[0]>[0];

/* =========================================================
   TYPED ERRORS
   ========================================================= */

export class ReviewError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "REVIEW_NOT_FOUND"
      | "REPLY_NOT_FOUND"
      | "TARGET_NOT_FOUND"
      | "REVIEW_EXISTS"
      | "INVALID_RATING"
      | "INVALID_TARGET"
      | "SELF_REVIEW"
      | "FORBIDDEN"
      | "DB_ERROR",
    public readonly httpStatus: number = 400
  ) {
    super(message);
    this.name = "ReviewError";
  }
}

function pgErrorCode(err: unknown): string | undefined {
  return typeof err === "object" && err !== null && "code" in err
    ? (err as { code?: string }).code
    : undefined;
}

const isUniqueViolation = (err: unknown) => pgErrorCode(err) === "23505";
const isCheckViolation = (err: unknown) => pgErrorCode(err) === "23514";

function clampPage(opts?: ListOptions) {
  const limit = Math.min(Math.max(opts?.limit ?? DEFAULT_PAGE_SIZE, 1), MAX_PAGE_SIZE);
  const offset = Math.max(opts?.offset ?? 0, 0);
  return { limit, offset };
}

function assertValidRating(rating: number): void {
  if (!Number.isInteger(rating) || rating < MIN_RATING || rating > MAX_RATING) {
    throw new ReviewError(
      `Rating must be a whole number between ${MIN_RATING} and ${MAX_RATING}`,
      "INVALID_RATING",
      400
    );
  }
}

/** Maps a ReviewTarget to the matching reviews column + value. */
function targetCondition(target: ReviewTarget) {
  if ("listingId" in target) return eq(reviews.listingId, target.listingId);
  if ("serviceId" in target) return eq(reviews.serviceId, target.serviceId);
  if ("hostelId" in target) return eq(reviews.hostelId, target.hostelId);
  if ("brandId" in target) return eq(reviews.brandId, target.brandId);
  if ("businessId" in target) return eq(reviews.businessId, target.businessId);
  if ("productId" in target) return eq(reviews.productId, target.productId);
  throw new ReviewError("A review target is required", "INVALID_TARGET", 400);
}

const avgSql = sql<string>`coalesce(round(avg(${reviews.rating})::numeric, 2), 0)::text`;
const countSql = sql<number>`count(*)::int`;

/* =========================================================
   RATING AGGREGATES (internal)
   =========================================================
   Recomputes the denormalised ratingAvg / ratingCount columns
   from PUBLISHED reviews only. Runs inside the same transaction
   as the review write so counts never drift.

   Updated rows:
   - users            (reviewee)
   - hostels
   - serviceProviders (via the reviewed service)
   - businesses
   - businessProducts
   ========================================================= */

async function recalcAggregatesTx(tx: Tx, review: TSelectReview): Promise<void> {
  // 1) Reviewee (user)
  const [userAgg] = await tx
    .select({ avg: avgSql, count: countSql })
    .from(reviews)
    .where(and(eq(reviews.revieweeId, review.revieweeId), eq(reviews.status, "published")));

  await tx
    .update(users)
    .set({
      ratingAvg: userAgg?.avg ?? "0",
      ratingCount: userAgg?.count ?? 0,
      updatedAt: new Date(),
    })
    .where(eq(users.id, review.revieweeId));

  // 2) Hostel
  if (review.hostelId) {
    const [hostelAgg] = await tx
      .select({ avg: avgSql, count: countSql })
      .from(reviews)
      .where(and(eq(reviews.hostelId, review.hostelId), eq(reviews.status, "published")));

    await tx
      .update(hostels)
      .set({
        ratingAvg: hostelAgg?.avg ?? "0",
        ratingCount: hostelAgg?.count ?? 0,
        updatedAt: new Date(),
      })
      .where(eq(hostels.id, review.hostelId));
  }

  // 3) Service -> its provider (services has no rating columns, providers do)
  if (review.serviceId) {
    const [svc] = await tx
      .select({ providerId: services.providerId })
      .from(services)
      .where(eq(services.id, review.serviceId))
      .limit(1);

    if (svc) {
      const [provAgg] = await tx
        .select({ avg: avgSql, count: countSql })
        .from(reviews)
        .innerJoin(services, eq(reviews.serviceId, services.id))
        .where(and(eq(services.providerId, svc.providerId), eq(reviews.status, "published")));

      await tx
        .update(serviceProviders)
        .set({
          ratingAvg: provAgg?.avg ?? "0",
          ratingCount: provAgg?.count ?? 0,
          updatedAt: new Date(),
        })
        .where(eq(serviceProviders.id, svc.providerId));
    }
  }

  // 4) Business
  if (review.businessId) {
    const [bizAgg] = await tx
      .select({ avg: avgSql, count: countSql })
      .from(reviews)
      .where(and(eq(reviews.businessId, review.businessId), eq(reviews.status, "published")));

    await tx
      .update(businesses)
      .set({
        ratingAvg: bizAgg?.avg ?? "0",
        ratingCount: bizAgg?.count ?? 0,
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, review.businessId));
  }

  // 5) Product
  if (review.productId) {
    const [prodAgg] = await tx
      .select({ avg: avgSql, count: countSql })
      .from(reviews)
      .where(and(eq(reviews.productId, review.productId), eq(reviews.status, "published")));

    await tx
      .update(businessProducts)
      .set({
        ratingAvg: prodAgg?.avg ?? "0",
        ratingCount: prodAgg?.count ?? 0,
        updatedAt: new Date(),
      })
      .where(eq(businessProducts.id, review.productId));
  }
}

/* =========================================================
   TARGET HELPERS
   ========================================================= */

/**
 * Finds the user who OWNS the reviewed item, so your controller can
 * set `revieweeId` safely (and that user can reply to the review).
 *
 *  listing  -> listings.sellerId
 *  service  -> serviceProviders.ownerId
 *  hostel   -> hostels.ownerId
 *  brand    -> brands.ownerId
 *  business -> businesses.ownerId
 *  product  -> businesses.ownerId (via the product's business)
 */
export const resolveRevieweeIdService = async (
  target: ReviewTarget
): Promise<string> => {
  let ownerId: string | undefined;

  if ("listingId" in target) {
    const row = await db.query.listings.findFirst({
      where: eq(listings.id, target.listingId),
      columns: { sellerId: true },
    });
    ownerId = row?.sellerId;
  } else if ("serviceId" in target) {
    const [row] = await db
      .select({ ownerId: serviceProviders.ownerId })
      .from(services)
      .innerJoin(serviceProviders, eq(services.providerId, serviceProviders.id))
      .where(eq(services.id, target.serviceId))
      .limit(1);
    ownerId = row?.ownerId;
  } else if ("hostelId" in target) {
    const row = await db.query.hostels.findFirst({
      where: eq(hostels.id, target.hostelId),
      columns: { ownerId: true },
    });
    ownerId = row?.ownerId;
  } else if ("brandId" in target) {
    const row = await db.query.brands.findFirst({
      where: eq(brands.id, target.brandId),
      columns: { ownerId: true },
    });
    ownerId = row?.ownerId;
  } else if ("businessId" in target) {
    const row = await db.query.businesses.findFirst({
      where: eq(businesses.id, target.businessId),
      columns: { ownerId: true },
    });
    ownerId = row?.ownerId;
  } else if ("productId" in target) {
    const [row] = await db
      .select({ ownerId: businesses.ownerId })
      .from(businessProducts)
      .innerJoin(businesses, eq(businessProducts.businessId, businesses.id))
      .where(eq(businessProducts.id, target.productId))
      .limit(1);
    ownerId = row?.ownerId;
  }

  if (!ownerId) {
    throw new ReviewError("Review target not found", "TARGET_NOT_FOUND", 404);
  }
  return ownerId;
};

/* =========================================================
   REVIEW — READ
   ========================================================= */

export const getReviewByIdService = (id: string) =>
  db.query.reviews.findFirst({
    where: eq(reviews.id, id),
    with: { reviewer: true, reviewee: true, replies: true },
  });

/** Published reviews for one target (listing / service / hostel / brand / business / product). */
export const getReviewsByTargetService = (
  target: ReviewTarget,
  opts?: ListOptions
) => {
  const { limit, offset } = clampPage(opts);
  return db.query.reviews.findMany({
    where: and(targetCondition(target), eq(reviews.status, "published")),
    with: { reviewer: true, replies: true },
    orderBy: [desc(reviews.createdAt)],
    limit,
    offset,
  });
};

/** Published reviews received by a user (seller / owner profile page). */
export const getReviewsForUserService = (
  revieweeId: string,
  opts?: ListOptions
) => {
  const { limit, offset } = clampPage(opts);
  return db.query.reviews.findMany({
    where: and(eq(reviews.revieweeId, revieweeId), eq(reviews.status, "published")),
    with: { reviewer: true, replies: true },
    orderBy: [desc(reviews.createdAt)],
    limit,
    offset,
  });
};

/** Reviews written by a user (includes hidden ones so they can see their own). */
export const getReviewsByReviewerService = (
  reviewerId: string,
  opts?: ListOptions
): Promise<TSelectReview[]> => {
  const { limit, offset } = clampPage(opts);
  return db
    .select()
    .from(reviews)
    .where(eq(reviews.reviewerId, reviewerId))
    .orderBy(desc(reviews.createdAt))
    .limit(limit)
    .offset(offset);
};

/** Admin: list by moderation status. */
export const getReviewsByStatusService = (
  status: ReviewStatus,
  opts?: ListOptions
): Promise<TSelectReview[]> => {
  const { limit, offset } = clampPage(opts);
  return db
    .select()
    .from(reviews)
    .where(eq(reviews.status, status))
    .orderBy(desc(reviews.createdAt))
    .limit(limit)
    .offset(offset);
};

/** Average, count and 1–5 star distribution for a target. */
export const getRatingSummaryService = async (
  target: ReviewTarget
): Promise<{
  average: number;
  count: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}> => {
  const rows = await db
    .select({
      rating: reviews.rating,
      count: countSql,
    })
    .from(reviews)
    .where(and(targetCondition(target), eq(reviews.status, "published")))
    .groupBy(reviews.rating);

  const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let total = 0;
  let sum = 0;
  for (const r of rows) {
    if (r.rating >= 1 && r.rating <= 5) {
      distribution[r.rating as 1 | 2 | 3 | 4 | 5] = r.count;
      total += r.count;
      sum += r.rating * r.count;
    }
  }
  return {
    average: total ? Math.round((sum / total) * 100) / 100 : 0,
    count: total,
    distribution,
  };
};

/** Has this reviewer already reviewed this target? */
export const hasUserReviewedService = async (
  reviewerId: string,
  target: ReviewTarget
): Promise<boolean> => {
  const row = await db.query.reviews.findFirst({
    where: and(eq(reviews.reviewerId, reviewerId), targetCondition(target)),
    columns: { id: true },
  });
  return !!row;
};

/**
 * Helper for `isVerifiedPurchase`: true if the reviewer completed
 * a trade for this listing as the buyer.
 */
export const hasCompletedTradeService = async (
  buyerId: string,
  listingId: string
): Promise<boolean> => {
  const row = await db.query.tradeDeals.findFirst({
    where: and(
      eq(tradeDeals.buyerId, buyerId),
      eq(tradeDeals.listingId, listingId),
      eq(tradeDeals.status, "completed")
    ),
    columns: { id: true },
  });
  return !!row;
};

/* =========================================================
   REVIEW — WRITE
   ========================================================= */

/**
 * Create a review and refresh rating aggregates atomically.
 * Runs on dbDirect (multi-statement write).
 */
export const createReviewService = async (
  review: TInsertReview
): Promise<TSelectReview> => {
  assertValidRating(review.rating);

  if (review.reviewerId === review.revieweeId) {
    throw new ReviewError("You cannot review yourself", "SELF_REVIEW", 400);
  }

  const targetCount = [
    review.listingId,
    review.serviceId,
    review.hostelId,
    review.brandId,
    review.businessId,
    review.productId,
  ].filter(Boolean).length;
  if (targetCount > 1) {
    throw new ReviewError(
      "A review can only target one item",
      "INVALID_TARGET",
      400
    );
  }

  try {
    return await dbDirect.transaction(async (tx) => {
      const [created] = await tx.insert(reviews).values(review).returning();
      if (!created) throw new ReviewError("Failed to create review", "DB_ERROR", 500);

      if (created.status === "published") {
        await recalcAggregatesTx(tx, created);
      }
      return created;
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new ReviewError(
        "You have already reviewed this item",
        "REVIEW_EXISTS",
        409
      );
    }
    if (isCheckViolation(err)) {
      throw new ReviewError("Invalid review data", "INVALID_RATING", 400);
    }
    throw err;
  }
};

/** Reviewer edits their own review (rating / title / body only). */
export const updateReviewService = async (
  id: string,
  reviewerId: string,
  patch: Partial<Pick<TInsertReview, "rating" | "title" | "body">>
): Promise<TSelectReview> => {
  if (patch.rating !== undefined) assertValidRating(patch.rating);

  return dbDirect.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(reviews)
      .where(eq(reviews.id, id))
      .limit(1)
      .for("update");

    if (!existing) throw new ReviewError("Review not found", "REVIEW_NOT_FOUND", 404);
    if (existing.reviewerId !== reviewerId) {
      throw new ReviewError("You can only edit your own review", "FORBIDDEN", 403);
    }

    const [updated] = await tx
      .update(reviews)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(reviews.id, id))
      .returning();
    if (!updated) throw new ReviewError("Review not found", "REVIEW_NOT_FOUND", 404);

    if (updated.status === "published") {
      await recalcAggregatesTx(tx, updated);
    }
    return updated;
  });
};

/**
 * Moderation: set status (published | hidden | removed).
 * Used by admins, and by `deleteReviewService` below.
 */
export const setReviewStatusService = async (
  id: string,
  status: ReviewStatus
): Promise<TSelectReview> => {
  return dbDirect.transaction(async (tx) => {
    const [updated] = await tx
      .update(reviews)
      .set({ status, updatedAt: new Date() })
      .where(eq(reviews.id, id))
      .returning();
    if (!updated) throw new ReviewError("Review not found", "REVIEW_NOT_FOUND", 404);

    await recalcAggregatesTx(tx, updated);
    return updated;
  });
};

/** Reviewer "deletes" their own review (soft: status -> removed). */
export const deleteReviewService = async (
  id: string,
  reviewerId: string
): Promise<TSelectReview> => {
  const existing = await db.query.reviews.findFirst({
    where: eq(reviews.id, id),
    columns: { id: true, reviewerId: true },
  });
  if (!existing) throw new ReviewError("Review not found", "REVIEW_NOT_FOUND", 404);
  if (existing.reviewerId !== reviewerId) {
    throw new ReviewError("You can only delete your own review", "FORBIDDEN", 403);
  }
  return setReviewStatusService(id, "removed");
};

/** Admin: bulk hide / remove / restore. */
export const bulkSetReviewStatusService = async (
  ids: string[],
  status: ReviewStatus
): Promise<number> => {
  if (ids.length === 0) return 0;

  return dbDirect.transaction(async (tx) => {
    const updated = await tx
      .update(reviews)
      .set({ status, updatedAt: new Date() })
      .where(inArray(reviews.id, ids))
      .returning();

    for (const row of updated) {
      await recalcAggregatesTx(tx, row);
    }
    return updated.length;
  });
};

/* =========================================================
   REVIEW REPLIES
   ========================================================= */

export const getRepliesByReviewService = (
  reviewId: string
): Promise<TSelectReviewReply[]> =>
  db
    .select()
    .from(reviewReplies)
    .where(eq(reviewReplies.reviewId, reviewId))
    .orderBy(reviewReplies.createdAt);

export const getReplyByIdService = (id: string) =>
  db.query.reviewReplies.findFirst({ where: eq(reviewReplies.id, id) });

/**
 * Only the reviewee (the seller / owner being reviewed) may reply.
 */
export const createReplyService = async (
  reply: TInsertReviewReply
): Promise<TSelectReviewReply> => {
  const review = await db.query.reviews.findFirst({
    where: eq(reviews.id, reply.reviewId),
    columns: { id: true, revieweeId: true, status: true },
  });
  if (!review) throw new ReviewError("Review not found", "REVIEW_NOT_FOUND", 404);
  if (review.status !== "published") {
    throw new ReviewError("You cannot reply to this review", "FORBIDDEN", 403);
  }
  if (review.revieweeId !== reply.userId) {
    throw new ReviewError(
      "Only the reviewed user can reply to this review",
      "FORBIDDEN",
      403
    );
  }

  const [created] = await db.insert(reviewReplies).values(reply).returning();
  if (!created) throw new ReviewError("Failed to create reply", "DB_ERROR", 500);
  return created;
};

export const updateReplyService = async (
  id: string,
  userId: string,
  body: string
): Promise<TSelectReviewReply> => {
  const existing = await getReplyByIdService(id);
  if (!existing) throw new ReviewError("Reply not found", "REPLY_NOT_FOUND", 404);
  if (existing.userId !== userId) {
    throw new ReviewError("You can only edit your own reply", "FORBIDDEN", 403);
  }

  const [updated] = await db
    .update(reviewReplies)
    .set({ body })
    .where(eq(reviewReplies.id, id))
    .returning();
  if (!updated) throw new ReviewError("Reply not found", "REPLY_NOT_FOUND", 404);
  return updated;
};

/** Author (or pass isAdmin = true) deletes a reply. */
export const deleteReplyService = async (
  id: string,
  userId: string,
  isAdmin = false
): Promise<void> => {
  const existing = await getReplyByIdService(id);
  if (!existing) throw new ReviewError("Reply not found", "REPLY_NOT_FOUND", 404);
  if (!isAdmin && existing.userId !== userId) {
    throw new ReviewError("You can only delete your own reply", "FORBIDDEN", 403);
  }
  await db.delete(reviewReplies).where(eq(reviewReplies.id, id));
};

/* =========================================================
   CRON / OPS HELPERS
   ========================================================= */

/**
 * Rebuild a user's ratingAvg / ratingCount from scratch.
 * Safe to run repeatedly (e.g. after a data fix or bulk moderation).
 */
export const recalcUserRatingService = async (userId: string): Promise<void> => {
  const [agg] = await db
    .select({ avg: avgSql, count: countSql })
    .from(reviews)
    .where(and(eq(reviews.revieweeId, userId), eq(reviews.status, "published")));

  await db
    .update(users)
    .set({
      ratingAvg: agg?.avg ?? "0",
      ratingCount: agg?.count ?? 0,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
};

/**
 * Rebuild a business's ratingAvg / ratingCount from scratch.
 */
export const recalcBusinessRatingService = async (
  businessId: string
): Promise<void> => {
  const [agg] = await db
    .select({ avg: avgSql, count: countSql })
    .from(reviews)
    .where(and(eq(reviews.businessId, businessId), eq(reviews.status, "published")));

  await db
    .update(businesses)
    .set({
      ratingAvg: agg?.avg ?? "0",
      ratingCount: agg?.count ?? 0,
      updatedAt: new Date(),
    })
    .where(eq(businesses.id, businessId));
};

/**
 * Rebuild a product's ratingAvg / ratingCount from scratch.
 */
export const recalcProductRatingService = async (
  productId: string
): Promise<void> => {
  const [agg] = await db
    .select({ avg: avgSql, count: countSql })
    .from(reviews)
    .where(and(eq(reviews.productId, productId), eq(reviews.status, "published")));

  await db
    .update(businessProducts)
    .set({
      ratingAvg: agg?.avg ?? "0",
      ratingCount: agg?.count ?? 0,
      updatedAt: new Date(),
    })
    .where(eq(businessProducts.id, productId));
};