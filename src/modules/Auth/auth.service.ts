// src/services/auth.service.ts

import db from "../../drizzle/db";
import { eq, and, isNull, gt, desc, lt } from "drizzle-orm";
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
   USER — READ
   ========================================================= */

export const getUserByPhoneService = async (
  phone: string
): Promise<TSelectUser | undefined> => {
  const user = await db.query.users.findFirst({
    where: eq(users.phone, phone),
  });
  return user;
};

export const getUserByEmailService = async (
  email: string
): Promise<TSelectUser | undefined> => {
  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  });
  return user;
};

export const getUserByIdService = async (
  id: string
): Promise<TSelectUser | undefined> => {
  const user = await db.query.users.findFirst({
    where: eq(users.id, id),
  });
  return user;
};

/* =========================================================
   USER — WRITE
   ========================================================= */

export const registerUserService = async (
  user: TInsertUser
): Promise<TSelectUser> => {
  const [newUser] = await db.insert(users).values(user).returning();

  if (!newUser) {
    throw new Error("Failed to create user");
  }

  return newUser;
};

export const updateLastLoginService = async (id: string): Promise<void> => {
  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, id));
};

export const updatePhoneVerificationService = async (
  id: string
): Promise<void> => {
  await db
    .update(users)
    .set({ isPhoneVerified: true, updatedAt: new Date() })
    .where(eq(users.id, id));
};

export const updateEmailVerificationService = async (
  id: string
): Promise<void> => {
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

  if (!updated) {
    throw new Error("User not found or password update failed");
  }

  return updated;
};

/* =========================================================
   OTP — WRITE
   ========================================================= */

// Mark any existing unconsumed OTPs for this phone + purpose as consumed
export const invalidateActiveOtpsService = async (
  phone: string,
  purpose: string
): Promise<void> => {
  await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(
      and(
        eq(otpCodes.phone, phone),
        eq(otpCodes.purpose, purpose),
        isNull(otpCodes.consumedAt)
      )
    );
};

// Insert a fresh OTP (controller generates the code + hashes it)
export const createOtpService = async (
  otp: TInsertOtpCode
): Promise<TSelectOtpCode> => {
  const [created] = await db.insert(otpCodes).values(otp).returning();

  if (!created) {
    throw new Error("Failed to create OTP");
  }

  return created;
};

export const incrementOtpAttemptsService = async (
  id: string,
  currentAttempts: number
): Promise<void> => {
  await db
    .update(otpCodes)
    .set({ attempts: currentAttempts + 1 })
    .where(eq(otpCodes.id, id));
};

export const consumeOtpService = async (id: string): Promise<void> => {
  await db
    .update(otpCodes)
    .set({ consumedAt: new Date() })
    .where(eq(otpCodes.id, id));
};

/* =========================================================
   OTP — READ
   ========================================================= */

// Latest unconsumed OTP for this phone + purpose (controller checks expiry & attempts)
export const getActiveOtpService = async (
  phone: string,
  purpose: string
): Promise<TSelectOtpCode | undefined> => {
  const record = await db.query.otpCodes.findFirst({
    where: and(
      eq(otpCodes.phone, phone),
      eq(otpCodes.purpose, purpose),
      isNull(otpCodes.consumedAt)
    ),
    orderBy: [desc(otpCodes.createdAt)],
  });

  return record;
};

// Optional cleanup helper — call from a cron job
export const deleteExpiredOtpsService = async (): Promise<void> => {
  await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date()));
};

/* =========================================================
   SESSION — WRITE
   ========================================================= */

// Insert a session (controller hashes the token, passes the hash in)
export const createSessionService = async (
  session: TInsertSession
): Promise<TSelectSession> => {
  const [created] = await db.insert(sessions).values(session).returning();

  if (!created) {
    throw new Error("Failed to create session");
  }

  return created;
};

export const revokeSessionService = async (id: string): Promise<void> => {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.id, id));
};

export const revokeAllUserSessionsService = async (
  userId: string
): Promise<void> => {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
};

/* =========================================================
   SESSION — READ
   ========================================================= */

// Live (non-revoked, non-expired) session for a token hash
export const getActiveSessionByTokenHashService = async (
  tokenHash: string
): Promise<TSelectSession | undefined> => {
  const session = await db.query.sessions.findFirst({
    where: and(
      eq(sessions.tokenHash, tokenHash),
      isNull(sessions.revokedAt),
      gt(sessions.expiresAt, new Date())
    ),
  });

  return session;
};

export const getUserSessionsService = async (
  userId: string
): Promise<TSelectSession[]> => {
  const list = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));

  return list;
};

// Optional cleanup helper — call from a cron job
export const deleteExpiredSessionsService = async (): Promise<void> => {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
};

/* =========================================================
   ADMIN — WRITE
   ========================================================= */

export const registerAdminUserService = async (
  admin: Omit<TInsertUser, "role">
): Promise<TSelectUser> => {
  const [newAdmin] = await db
    .insert(users)
    .values({
      ...admin,
      role: "admin",
    })
    .returning();

  if (!newAdmin) {
    throw new Error("Failed to register admin");
  }

  return newAdmin;
};