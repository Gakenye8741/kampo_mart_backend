// src/services/auth.service.ts
import db, { dbDirect } from "../../drizzle/db";
import { eq, and, isNull, gt, desc, lt, sql } from "drizzle-orm";
import {
  TSelectUser,
  TInsertUser,
  TSelectOtpCode,
  TInsertOtpCode,
  TSelectSession,
  TInsertSession,
  users,
  otpCodes,
  sessions,
} from "../../drizzle/schema";

/* =========================================================
   CONSTANTS
   ========================================================= */

export const MAX_OTP_ATTEMPTS = 5;

export type OtpPurpose = "phone_verify" | "email_verify" | "password_reset";
export type OtpChannel = "sms" | "email";

/* =========================================================
   TYPED ERRORS
   ========================================================= */

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "USER_EXISTS"
      | "USER_NOT_FOUND"
      | "OTP_NOT_FOUND"
      | "OTP_EXPIRED"
      | "OTP_MAX_ATTEMPTS"
      | "OTP_INVALID"
      | "SESSION_INVALID"
      | "INVALID_CREDENTIALS"
      | "DB_ERROR",
    public readonly httpStatus: number = 400
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "23505"
  );
}

/* =========================================================
   USER — READ
   ========================================================= */

export const getUserByPhoneService = (phone: string) =>
  db.query.users.findFirst({ where: eq(users.phone, phone) });

export const getUserByEmailService = (email: string) =>
  db.query.users.findFirst({ where: eq(users.email, email) });

export const getUserByIdService = (id: string) =>
  db.query.users.findFirst({ where: eq(users.id, id) });

/* =========================================================
   USER — WRITE
   ========================================================= */

async function insertUser(
  user: TInsertUser,
  forcedRole?: TInsertUser["role"]
): Promise<TSelectUser> {
  try {
    const [row] = await db
      .insert(users)
      .values(forcedRole ? { ...user, role: forcedRole } : user)
      .returning();
    if (!row) throw new AuthError("Failed to create user", "DB_ERROR", 500);
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw new AuthError(
        "An account with this phone or email already exists",
        "USER_EXISTS",
        409
      );
    }
    throw err;
  }
}

export const registerUserService = (user: TInsertUser): Promise<TSelectUser> =>
  insertUser(user);

export const registerAdminUserService = (
  admin: Omit<TInsertUser, "role">
): Promise<TSelectUser> => insertUser(admin as TInsertUser, "admin");

export const updateLastLoginService = async (id: string): Promise<void> => {
  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, id));
};

export const updatePhoneVerificationService = async (id: string): Promise<void> => {
  await db
    .update(users)
    .set({ isPhoneVerified: true, updatedAt: new Date() })
    .where(eq(users.id, id));
};

export const updateEmailVerificationService = async (id: string): Promise<void> => {
  await db
    .update(users)
    .set({ isEmailVerified: true, updatedAt: new Date() })
    .where(eq(users.id, id));
};

export const updateUserPasswordService = async (
  id: string,
  passwordHash: string
): Promise<TSelectUser> => {
  const [updated] = await db
    .update(users)
    .set({ passwordHash, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  if (!updated) throw new AuthError("User not found", "USER_NOT_FOUND", 404);
  return updated;
};

export const updateUserRoleService = async (
  id: string,
  role: TInsertUser["role"]
): Promise<TSelectUser> => {
  const [updated] = await db
    .update(users)
    .set({ role, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  if (!updated) throw new AuthError("User not found", "USER_NOT_FOUND", 404);
  return updated;
};

export const setUserActiveService = async (
  id: string,
  isActive: boolean
): Promise<TSelectUser> => {
  const [updated] = await db
    .update(users)
    .set({ isActive, updatedAt: new Date() })
    .where(eq(users.id, id))
    .returning();
  if (!updated) throw new AuthError("User not found", "USER_NOT_FOUND", 404);
  return updated;
};

/* =========================================================
   OTP  (keyed by channel + destination)
   ========================================================= */

/* =========================================================
   CONSTANTS
   ========================================================= */



/* =========================================================
   OTP
   =========================================================
   Your schema stores only `phone`. For `email_verify`, we store
   the email address in the same `phone` column — the `purpose`
   column keeps the two namespaces separate, so lookups are
   unambiguous. No schema change required.
   ========================================================= */

export const invalidateActiveOtpsService = async (
  key: string,
  purpose: OtpPurpose
): Promise<void> => {
  await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(otpCodes.phone, key),
        eq(otpCodes.purpose, purpose),
        isNull(otpCodes.consumedAt)
      )
    );
};

/**
 * Atomic: invalidate any live OTP for this (key, purpose) and insert
 * a fresh one — in one transaction so two concurrent requests can't
 * both insert a live OTP.
 *
 * Runs on dbDirect (unpooled) because it is a multi-statement write.
 */
export const issueOtpService = async (
  otp: TInsertOtpCode
): Promise<TSelectOtpCode> => {
  return dbDirect.transaction(async (tx) => {
    const purpose = otp.purpose ?? "login";
    const key = otp.phone;

    await tx
      .update(otpCodes)
      .set({ consumedAt: new Date() })
      .where(
        and(
          eq(otpCodes.phone, key),
          eq(otpCodes.purpose, purpose),
          isNull(otpCodes.consumedAt)
        )
      );

    const [created] = await tx.insert(otpCodes).values({ ...otp, purpose }).returning();
    if (!created) throw new AuthError("Failed to create OTP", "DB_ERROR", 500);
    return created;
  });
};

export const getActiveOtpService = (
  key: string,
  purpose: OtpPurpose
): Promise<TSelectOtpCode | undefined> =>
  db.query.otpCodes.findFirst({
    where: and(
      eq(otpCodes.phone, key),
      eq(otpCodes.purpose, purpose),
      isNull(otpCodes.consumedAt)
    ),
    orderBy: [desc(otpCodes.createdAt)],
  });

/**
 * Atomic verify: fetch the active OTP, check expiry + attempts,
 * increment attempts on mismatch, mark consumed on success.
 *
 * MUST run on dbDirect because it uses SELECT ... FOR UPDATE inside
 * a transaction (pooled Neon connections can lose transaction state).
 */
export const verifyAndConsumeOtpService = async (
  key: string,
  purpose: OtpPurpose,
  codeMatches: (storedHash: string) => Promise<boolean>
): Promise<TSelectOtpCode> => {
  return dbDirect.transaction(async (tx) => {
    const [otp] = await tx
      .select()
      .from(otpCodes)
      .where(
        and(
          eq(otpCodes.phone, key),
          eq(otpCodes.purpose, purpose),
          isNull(otpCodes.consumedAt)
        )
      )
      .orderBy(desc(otpCodes.createdAt))
      .limit(1)
      .for("update");

    if (!otp) throw new AuthError("No active OTP found", "OTP_NOT_FOUND", 400);
    if (otp.expiresAt <= new Date())
      throw new AuthError("OTP has expired", "OTP_EXPIRED", 400);
    // FIXED: was `otp.attempts >= (otp.attempts ?? 5)` — always false
    if (otp.attempts >= MAX_OTP_ATTEMPTS)
      throw new AuthError("Too many attempts", "OTP_MAX_ATTEMPTS", 429);

    const ok = await codeMatches(otp.codeHash);
    if (!ok) {
      await tx
        .update(otpCodes)
        .set({ attempts: otp.attempts + 1 })
        .where(eq(otpCodes.id, otp.id));
      throw new AuthError("Invalid OTP code", "OTP_INVALID", 400);
    }

    await tx
      .update(otpCodes)
      .set({ consumedAt: new Date() })
      .where(eq(otpCodes.id, otp.id));

    return { ...otp, consumedAt: new Date() };
  });
};

/* =========================================================
   SESSION
   ========================================================= */

export const createSessionService = async (
  session: TInsertSession
): Promise<TSelectSession> => {
  const [created] = await db.insert(sessions).values(session).returning();
  if (!created) throw new AuthError("Failed to create session", "DB_ERROR", 500);
  return created;
};

export const revokeSessionService = async (id: string): Promise<void> => {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.id, id));
};

export const revokeAllUserSessionsService = async (
  userId: string,
  exceptSessionId?: string
): Promise<void> => {
  const where = exceptSessionId
    ? and(
        eq(sessions.userId, userId),
        isNull(sessions.revokedAt),
        sql`${sessions.id} <> ${exceptSessionId}`
      )
    : and(eq(sessions.userId, userId), isNull(sessions.revokedAt));

  await db.update(sessions).set({ revokedAt: new Date() }).where(where);
};

export const getActiveSessionByTokenHashService = (
  tokenHash: string
): Promise<TSelectSession | undefined> =>
  db.query.sessions.findFirst({
    where: and(
      eq(sessions.tokenHash, tokenHash),
      isNull(sessions.revokedAt),
      gt(sessions.expiresAt, new Date())
    ),
  });

export const getUserSessionsService = (
  userId: string
): Promise<TSelectSession[]> =>
  db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));

/* =========================================================
   CRON / OPS HELPERS
   ========================================================= */

/**
 * Delete OTPs that are expired OR were consumed more than a day ago.
 * Call from a cron job; safe to run repeatedly.
 */
export const pruneOtpsService = async (): Promise<number> => {
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const rows = await db
    .delete(otpCodes)
    .where(
      sql`${otpCodes.expiresAt} < now() OR (${otpCodes.consumedAt} IS NOT NULL AND ${otpCodes.consumedAt} < ${oneDayAgo})`
    )
    .returning({ id: otpCodes.id });
  return rows.length;
};

export const deleteExpiredSessionsService = async (): Promise<number> => {
  const rows = await db
    .delete(sessions)
    .where(lt(sessions.expiresAt, new Date()))
    .returning({ id: sessions.id });
  return rows.length;
};