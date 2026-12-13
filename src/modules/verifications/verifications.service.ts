// verifications.service.ts
import db from "../../drizzle/db";
import {
  verifications,
  verificationDocuments,
  serviceProviders,
  users,
  verificationTypeEnum,
  TInsertVerification,
  TSelectVerification,
  TSelectVerificationDocument,
} from "../../drizzle/schema";

import {
  eq,
  and,
  or,
  ilike,
  asc,
  desc,
  count,
  ne,
  inArray,
  type SQL,
} from "drizzle-orm";

/* =========================================================
   TYPES & INTERFACES
   ========================================================= */

/**
 * Supported verification sorting fields.
 */
export type VerificationSortBy =
  | "createdAt"
  | "updatedAt"
  | "status"
  | "type";

/**
 * Verification sorting direction.
 */
export type VerificationSortOrder = "asc" | "desc";

/**
 * Verification listing filters.
 *
 * Used by:
 * - Admin moderation queue
 * - User history dashboard
 * - Verification search
 */
export interface ListVerificationsFilters {
  userId?: string;
  type?: TSelectVerification["type"];
  status?: TSelectVerification["status"];

  page?: number;
  limit?: number;

  sortBy?: VerificationSortBy;
  sortOrder?: VerificationSortOrder;
}

/**
 * Pagination metadata.
 */
export interface VerificationPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

/**
 * Paginated verification response.
 */
export interface PaginatedVerifications {
  data: TSelectVerification[];
  pagination: VerificationPagination;
}

/**
 * Document input when creating a verification request.
 */
export interface VerificationDocumentInput {
  documentType: string;
  fileUrl: string;
}

/**
 * Required and optional fields when creating a verification.
 */
export type CreateVerificationPayload = Pick<
  TInsertVerification,
  "type"
> &
  Partial<
    Pick<
      TInsertVerification,
      "businessName" | "idNumber"
    >
  > & {
    documents: VerificationDocumentInput[];
  };

/**
 * Allowed verification update fields (Admin).
 */
export type ReviewVerificationPayload = {
  status: "approved" | "rejected";
  rejectionReason?: string;
};

/**
 * Verification dashboard statistics.
 */
export interface VerificationStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  expired: number;
}

/* =========================================================
   INTERNAL HELPERS
   ========================================================= */

/**
 * Normalizes pagination values.
 */
const normalizePagination = (
  page?: number,
  limit?: number
) => {
  const safePage =
    Number.isFinite(page) && page
      ? Math.max(1, Math.floor(page))
      : 1;

  const safeLimit =
    Number.isFinite(limit) && limit
      ? Math.min(100, Math.max(1, Math.floor(limit)))
      : 20;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

/**
 * Builds reusable verification filters.
 */
const buildVerificationConditions = (
  filters: Partial<ListVerificationsFilters>
): SQL[] => {
  const conditions: SQL[] = [];

  const {
    userId,
    type,
    status,
  } = filters;

  if (userId) {
    conditions.push(eq(verifications.userId, userId));
  }

  if (type) {
    conditions.push(eq(verifications.type, type));
  }

  if (status) {
    conditions.push(eq(verifications.status, status));
  }

  return conditions;
};

/**
 * Returns a safe sorting column.
 */
const getVerificationSortColumn = (
  sortBy: VerificationSortBy = "createdAt"
) => {
  const columns = {
    createdAt: verifications.createdAt,
    updatedAt: verifications.updatedAt,
    status: verifications.status,
    type: verifications.type,
  };

  return columns[sortBy] ?? verifications.createdAt;
};

/**
 * Checks whether a verification exists.
 */
const findVerificationOrThrow = async (
  id: string
): Promise<TSelectVerification> => {
  const verification = await db.query.verifications.findFirst({
    where: eq(verifications.id, id),
  });

  if (!verification) {
    throw new Error("Verification request not found");
  }

  return verification;
};

/**
 * Syncs the isVerified badge on a user's Service Providers.
 * Called when a business/student verification is approved or revoked.
 */
const syncProviderVerificationBadge = async (
  userId: string,
  isVerified: boolean,
  executor: any = db
) => {
  await executor
    .update(serviceProviders)
    .set({ isVerified })
    .where(eq(serviceProviders.ownerId, userId));
};

/* =========================================================
   VERIFICATION — CREATE (USER)
   ========================================================= */

/**
 * Creates a new verification request.
 *
 * Features:
 * - Checks if the user already has a pending/approved request of the same type.
 * - Creates the verification record.
 * - Attaches the uploaded documents.
 *
 * The database is protected against duplicates by the service logic.
 */
export const createVerificationService = async (
  userId: string,
  payload: CreateVerificationPayload
): Promise<TSelectVerification> => {
  // 1. Check for existing pending/approved request
  const existing = await db.query.verifications.findFirst({
    where: and(
      eq(verifications.userId, userId),
      eq(verifications.type, payload.type),
      inArray(verifications.status, ["pending", "approved"])
    ),
  });

  if (existing) {
    throw new Error(
      `You already have a ${existing.status} ${payload.type} verification request.`
    );
  }

  // 2. Create verification + documents in a transaction
  return await db.transaction(async (tx) => {
    const [newVerification] = await tx
      .insert(verifications)
      .values({
        userId,
        type: payload.type,
        businessName: payload.businessName ?? null,
        idNumber: payload.idNumber ?? null,
        status: "pending",
      })
      .returning();

    if (!newVerification) {
      throw new Error("Failed to create verification request");
    }

    if (payload.documents && payload.documents.length > 0) {
      await tx.insert(verificationDocuments).values(
        payload.documents.map((doc) => ({
          verificationId: newVerification.id,
          documentType: doc.documentType,
          fileUrl: doc.fileUrl,
        }))
      );
    }

    return newVerification;
  });
};

/* =========================================================
   VERIFICATION — READ BY ID
   ========================================================= */

/**
 * Retrieves a verification using its UUID.
 * Includes attached documents and the user who requested it.
 */
export const getVerificationByIdService = async (
  id: string
): Promise<TSelectVerification | undefined> => {
  return db.query.verifications.findFirst({
    where: eq(verifications.id, id),
  });
};

/**
 * Retrieves a verification with its associated documents.
 */
export const getVerificationDetailsService = async (
  id: string
): Promise<any> => {
  return db.query.verifications.findFirst({
    where: eq(verifications.id, id),
    with: {
      documents: true,
      user: { columns: { id: true, fullName: true, email: true, phone: true } },
    },
  });
};

/* =========================================================
   VERIFICATION — LIST ALL / SEARCH / FILTER / PAGINATION
   ========================================================= */

/**
 * Retrieves verifications with:
 *
 * - User filtering
 * - Type filtering
 * - Status filtering
 * - Pagination
 * - Sorting
 *
 * Admins can retrieve all verifications.
 */
export const listVerificationsService = async (
  filters: ListVerificationsFilters = {}
): Promise<PaginatedVerifications> => {
  const {
    page,
    limit,
    offset,
  } = normalizePagination(
    filters.page,
    filters.limit
  );

  const conditions = buildVerificationConditions(filters);

  const whereCondition =
    conditions.length > 0
      ? and(...conditions)
      : undefined;

  const sortColumn = getVerificationSortColumn(
    filters.sortBy
  );

  const orderBy =
    filters.sortOrder === "asc"
      ? asc(sortColumn)
      : desc(sortColumn);

  const [data, totalResult] = await Promise.all([
    db
      .select()
      .from(verifications)
      .where(whereCondition)
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset),

    db
      .select({
        total: count(),
      })
      .from(verifications)
      .where(whereCondition),
  ]);

  const total = Number(totalResult[0]?.total ?? 0);

  const totalPages = Math.ceil(total / limit);

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

/* =========================================================
   VERIFICATION — USER HISTORY
   ========================================================= */

/**
 * Retrieves a user's own verification history.
 */
export const getMyVerificationsService = async (
  userId: string,
  filters: Omit<ListVerificationsFilters, "userId"> = {}
): Promise<PaginatedVerifications> => {
  return listVerificationsService({
    ...filters,
    userId,
  });
};

/* =========================================================
   VERIFICATION — ADMIN QUEUE
   ========================================================= */

/**
 * Retrieves pending verifications for the admin queue.
 * Oldest first, so the longest-waiting requests are reviewed first.
 */
export const getPendingVerificationsService = async (
  filters: Omit<ListVerificationsFilters, "status"> = {}
): Promise<PaginatedVerifications> => {
  return listVerificationsService({
    ...filters,
    status: "pending",
    sortBy: "createdAt",
    sortOrder: "asc",
  });
};

/* =========================================================
   VERIFICATION — REVIEW (ADMIN APPROVE/REJECT)
   ========================================================= */

/**
 * Admin approves or rejects a pending verification request.
 *
 * Side effects:
 * - Approving a "business" or "student" request sets isVerified = true
 *   on all Service Providers owned by the user.
 * - Rejecting a request requires a reason.
 */
export const reviewVerificationService = async (
  id: string,
  adminId: string,
  payload: ReviewVerificationPayload
): Promise<TSelectVerification> => {
  const verification = await findVerificationOrThrow(id);

  if (verification.status !== "pending") {
    throw new Error(
      `This verification request is already ${verification.status}`
    );
  }

  return await db.transaction(async (tx) => {
    // 1. Update the verification record
    const [updated] = await tx
      .update(verifications)
      .set({
        status: payload.status,
        reviewedById: adminId,
        reviewedAt: new Date(),
        rejectionReason:
          payload.status === "rejected"
            ? payload.rejectionReason ?? null
            : null,
      })
      .where(eq(verifications.id, id))
      .returning();

    if (!updated) {
      throw new Error("Failed to update verification status");
    }

    // 2. If APPROVED and type is business/student, verify their providers
    if (
      payload.status === "approved" &&
      (verification.type === "business" ||
        verification.type === "student")
    ) {
      await syncProviderVerificationBadge(verification.userId, true, tx);
    }

    return updated;
  });
};

/* =========================================================
   VERIFICATION — REVOKE (ADMIN)
   ========================================================= */

/**
 * Admin revokes a previously approved verification.
 *
 * Side effects:
 * - Removes the isVerified badge from all of the user's Service Providers.
 */
export const revokeVerificationService = async (
  id: string,
  adminId: string,
  reason: string
): Promise<TSelectVerification> => {
  const verification = await findVerificationOrThrow(id);

  if (verification.status !== "approved") {
    throw new Error("Only approved verifications can be revoked");
  }

  return await db.transaction(async (tx) => {
    const [revoked] = await tx
      .update(verifications)
      .set({
        status: "rejected",
        reviewedById: adminId,
        reviewedAt: new Date(),
        rejectionReason: reason,
      })
      .where(eq(verifications.id, id))
      .returning();

    if (!revoked) {
      throw new Error("Failed to revoke verification");
    }

    // Remove the badge from their providers
    if (
      verification.type === "business" ||
      verification.type === "student"
    ) {
      await syncProviderVerificationBadge(verification.userId, false, tx);
    }

    return revoked;
  });
};

/* =========================================================
   VERIFICATION — EXPIRE (ADMIN)
   ========================================================= */

/**
 * Marks an approved verification as expired (e.g. student ID expired).
 *
 * Side effects:
 * - Removes the isVerified badge from the user's Service Providers.
 */
export const expireVerificationService = async (
  id: string,
  reason?: string
): Promise<TSelectVerification> => {
  const verification = await findVerificationOrThrow(id);

  if (verification.status !== "approved") {
    throw new Error("Only approved verifications can be expired");
  }

  return await db.transaction(async (tx) => {
    const [expired] = await tx
      .update(verifications)
      .set({
        status: "expired",
        rejectionReason: reason ?? null,
      })
      .where(eq(verifications.id, id))
      .returning();

    if (!expired) {
      throw new Error("Failed to expire verification");
    }

    if (
      verification.type === "business" ||
      verification.type === "student"
    ) {
      await syncProviderVerificationBadge(verification.userId, false, tx);
    }

    return expired;
  });
};

/* =========================================================
   VERIFICATION — COUNT & STATS
   ========================================================= */

/**
 * Counts all verifications.
 */
export const countVerificationsService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(verifications);

  return Number(result?.total ?? 0);
};

/**
 * Counts pending verifications.
 */
export const countPendingVerificationsService = async (): Promise<number> => {
  const [result] = await db
    .select({
      total: count(),
    })
    .from(verifications)
    .where(eq(verifications.status, "pending"));

  return Number(result?.total ?? 0);
};

/**
 * Retrieves verification statistics for the admin dashboard.
 */
export const getVerificationStatsService = async (): Promise<VerificationStats> => {
  const [total, pending, approved, rejected, expired] = await Promise.all([
    countVerificationsService(),
    countPendingVerificationsService(),
    db.select({ total: count() }).from(verifications).where(eq(verifications.status, "approved")).then((r) => Number(r[0]?.total ?? 0)),
    db.select({ total: count() }).from(verifications).where(eq(verifications.status, "rejected")).then((r) => Number(r[0]?.total ?? 0)),
    db.select({ total: count() }).from(verifications).where(eq(verifications.status, "expired")).then((r) => Number(r[0]?.total ?? 0)),
  ]);

  return {
    total,
    pending,
    approved,
    rejected,
    expired,
  };
};

/* =========================================================
   VERIFICATION — CHECK EXISTENCE
   ========================================================= */

/**
 * Checks whether a verification exists.
 */
export const verificationExistsService = async (
  id: string
): Promise<boolean> => {
  const verification = await db.query.verifications.findFirst({
    where: eq(verifications.id, id),
    columns: {
      id: true,
    },
  });

  return Boolean(verification);
};

/* =========================================================
   VERIFICATION — CHECK USER STATUS
   ========================================================= */

/**
 * Checks if a specific user has an approved verification.
 * Useful for the frontend to quickly determine if a user 
 * should see the "Verified" badge on their profile.
 */
export const checkUserVerificationStatusService = async (
  userId: string
): Promise<{
  isVerified: boolean;
  approvedType: string | null;
}> => {
  // Look for any approved verification for this user
  const approvedVerification = await db.query.verifications.findFirst({
    where: and(
      eq(verifications.userId, userId),
      eq(verifications.status, "approved")
    ),
    columns: { type: true },
  });

  return {
    isVerified: Boolean(approvedVerification),
    approvedType: approvedVerification?.type ?? null,
  };
};