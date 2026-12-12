// src/controllers/auth.controller.ts

import { RequestHandler, Request, Response } from "express";
import crypto from "crypto";
import {
  getUserByPhoneService,
  getUserByEmailService,
  getUserByIdService,
  registerUserService,
  registerAdminUserService,
  updateLastLoginService,
  updatePhoneVerificationService,
  updateEmailVerificationService,
  updateUserPasswordService,
  issueOtpService,
  verifyAndConsumeOtpService,
  createSessionService,
  revokeSessionService,
  revokeAllUserSessionsService,
  getActiveSessionByTokenHashService,
  getUserSessionsService,
  AuthError,
  MAX_OTP_ATTEMPTS,
  type OtpPurpose,
} from "./auth.service";
import {
  signupValidator,
  requestOtpValidator,
  resendOtpValidator,
  verifyOtpValidator,
  loginWithPasswordValidator,
  setPasswordValidator,
  passwordResetRequestValidator,
  passwordResetConfirmValidator,
  adminRegistrationValidator,
} from "../../validators/auth.validator";
import {
  sendOtpEmail,
  sendPasswordResetEmail,
  sendWelcomeEmail,
} from "../../middlewares/mailer";
import { z } from "zod";

/* =========================================================
   CONSTANTS
   ========================================================= */

const SESSION_COOKIE_NAME = "kmp_session";
const SESSION_DURATION_DAYS = 30;
const OTP_EXPIRY_MINUTES = 10;

const OTP_PURPOSE = {
  PHONE_VERIFY: "phone_verify" as OtpPurpose,
  EMAIL_VERIFY: "email_verify" as OtpPurpose,
  PASSWORD_RESET: "password_reset" as OtpPurpose,
};

/* =========================================================
   UTILS
   ========================================================= */

const hashString = (input: string): string =>
  crypto.createHash("sha256").update(input).digest("hex");

const hashPassword = (password: string): string => {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
};

const verifyPassword = (password: string, stored: string): boolean => {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64).toString("hex");
  if (candidate.length !== hash.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(hash, "hex"),
    Buffer.from(candidate, "hex")
  );
};

const generateOtpCode = (): string =>
  Math.floor(100000 + Math.random() * 900000).toString();

const generateSessionToken = (): string =>
  crypto.randomBytes(32).toString("hex");

const otpExpiresAt = (): Date =>
  new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

/** Normalise Kenyan phone: 07… / +2547… / 2547… → 2547… */
const normalisePhone = (input: string): string => {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("254")) return digits;
  if (digits.startsWith("0")) return "254" + digits.slice(1);
  return "254" + digits;
};

const isEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

const setAuthCookie = (res: Response, token: string, expiresAt: Date): void => {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
    maxAge: expiresAt.getTime() - Date.now(),
    path: "/",
  });
};

const clearAuthCookie = (res: Response): void => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
};

/** Map AuthError → HTTP; anything else → 500 */
const sendError = (res: Response, err: unknown): void => {
  if (err instanceof AuthError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code });
    return;
  }
  console.error("[AUTH UNHANDLED]", err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
};

/** Public-safe user shape (never leaks passwordHash) */
const publicUser = (u: any) => ({
  id: u.id,
  fullName: u.fullName,
  phone: u.phone,
  email: u.email,
  role: u.role,
  campusId: u.campusId,
  avatarUrl: u.avatarUrl,
  isPhoneVerified: u.isPhoneVerified,
  isEmailVerified: u.isEmailVerified,
});

/* =========================================================
   SHARED OTP HELPERS
   ========================================================= */

async function issueAndSendOtp(params: {
  key: string;
  purpose: OtpPurpose;
  fullName: string;
  email: string;
  isPasswordReset?: boolean;
}): Promise<void> {
  const code = generateOtpCode();
  await issueOtpService({
    phone: params.key, // schema stores email in `phone` for email_verify
    codeHash: hashString(code),
    purpose: params.purpose,
    expiresAt: otpExpiresAt(),
  });

  // Password reset uses its dedicated template; everything else uses
  // the purpose-aware OTP template so the email says WHAT it is for.
  if (params.isPasswordReset || params.purpose === OTP_PURPOSE.PASSWORD_RESET) {
    await sendPasswordResetEmail(params.email, params.fullName, code);
    return;
  }

  const emailPurpose: "email_verify" | "phone_verify" =
    params.purpose === OTP_PURPOSE.EMAIL_VERIFY ? "email_verify" : "phone_verify";

  await sendOtpEmail(params.email, params.fullName, code, emailPurpose);
}
async function verifyOtp(key: string, purpose: OtpPurpose, code: string) {
  return verifyAndConsumeOtpService(key, purpose, async (stored) =>
    hashString(code) === stored
  );
}

/* =========================================================
   SIGNUP
   ========================================================= */

export const signup: RequestHandler = async (req, res) => {
  try {
    const parsed = signupValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { fullName, phone, email, campusId, role, password } = parsed.data;

    if (!email) {
      return void res
        .status(400)
        .json({ error: "Please provide an email so we can send a verification code." });
    }

    if (await getUserByPhoneService(phone)) {
      return void res
        .status(409)
        .json({ error: "An account with this phone number already exists.", code: "USER_EXISTS" });
    }
    if (await getUserByEmailService(email)) {
      return void res
        .status(409)
        .json({ error: "An account with this email already exists.", code: "USER_EXISTS" });
    }

    const newUser = await registerUserService({
      fullName,
      phone,
      email,
      campusId: campusId ?? null,
      role: role ?? "student",
      passwordHash: password ? hashPassword(password) : null,
      isPhoneVerified: false,
      isEmailVerified: false,
      isActive: true,
    });

    // Email verification OTP (keyed by email, purpose email_verify).
    // FAIL LOUDLY: if the OTP cannot be issued, do NOT return 201 —
    // the user would be unable to verify and therefore unable to log in.
    try {
      await issueAndSendOtp({
        key: email,
        purpose: OTP_PURPOSE.EMAIL_VERIFY,
        fullName,
        email,
      });
    } catch (otpErr) {
      console.error(`[SIGNUP OTP FAIL] ${email}:`, otpErr);
      return void res.status(502).json({
        error:
          "Account created, but we could not issue a verification code. Please request a new code.",
        code: "OTP_ISSUE_FAILED",
      });
    }

    sendWelcomeEmail(email, fullName).catch((e) =>
      console.error("[WELCOME FAIL]", e)
    );

    return void res.status(201).json({
      message: "Account created. Check your email for the verification code.",
      user: publicUser(newUser),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   LOGIN  (password only — phone OR email, NO OTP)
   ========================================================= */

export const login: RequestHandler = async (req, res) => {
  try {
    const parsed = loginWithPasswordValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const raw = parsed.data.identifier.trim();
    const identifier = isEmail(raw) ? raw.toLowerCase() : normalisePhone(raw);

    const user = isEmail(identifier)
      ? await getUserByEmailService(identifier)
      : await getUserByPhoneService(identifier);

    // Generic failure — no user enumeration
    if (!user || !user.isActive || !user.passwordHash) {
      return void res
        .status(401)
        .json({ error: "Invalid credentials.", code: "INVALID_CREDENTIALS" });
    }

    if (!verifyPassword(parsed.data.password, user.passwordHash)) {
      return void res
        .status(401)
        .json({ error: "Invalid credentials.", code: "INVALID_CREDENTIALS" });
    }

    // Block login when the account has an email that is not yet verified.
    // Accounts with no email on file are exempt (phone-only / seed accounts).
    if (user.email && !user.isEmailVerified) {
      return void res.status(403).json({
        error:
          "Please verify your email before logging in. Check your inbox for the code.",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    await updateLastLoginService(user.id);

    const rawToken = generateSessionToken();
    const expiresAt = new Date(
      Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000
    );
    await createSessionService({
      userId: user.id,
      tokenHash: hashString(rawToken),
      expiresAt,
      ip: req.ip ?? null,
      userAgent: req.get("user-agent") ?? null,
    });
    setAuthCookie(res, rawToken, expiresAt);

    return void res.status(200).json({
      message: `Welcome back, ${user.fullName.split(" ")[0]}! 👋`,
      user: publicUser(user),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   REQUEST / RESEND OTP
   ========================================================= */

export const requestOtp: RequestHandler = async (req, res) => {
  try {
    const parsed = requestOtpValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { phone, email, purpose } = parsed.data;

    // ── email_verify path ──────────────────────────────────────
    if (purpose === "email_verify") {
      if (!email) {
        return void res
          .status(400)
          .json({ error: "Email is required for email verification." });
      }

      const user = await getUserByEmailService(email);

      // Always 200 — no enumeration
      if (!user || !user.email) {
        return void res
          .status(200)
          .json({ message: "If an account exists, a code has been sent." });
      }

      if (user.isEmailVerified) {
        return void res.status(400).json({
          error: "This email is already verified.",
          code: "EMAIL_ALREADY_VERIFIED",
        });
      }

      await issueAndSendOtp({
        key: email,
        purpose: OTP_PURPOSE.EMAIL_VERIFY,
        fullName: user.fullName,
        email,
      });

      return void res.status(200).json({ message: "Verification code sent. 📩" });
    }

    // ── phone_verify / password_reset path (unchanged) ─────────
    if (!phone) {
      return void res.status(400).json({ error: "Phone is required." });
    }

    const user = await getUserByPhoneService(phone);
    if (!user || !user.email) {
      return void res
        .status(200)
        .json({ message: "If an account exists, a code has been sent." });
    }

    const otpPurpose: OtpPurpose =
      purpose === "password_reset"
        ? OTP_PURPOSE.PASSWORD_RESET
        : OTP_PURPOSE.PHONE_VERIFY;

    await issueAndSendOtp({
      key: phone,
      purpose: otpPurpose,
      fullName: user.fullName,
      email: user.email,
      isPasswordReset: otpPurpose === OTP_PURPOSE.PASSWORD_RESET,
    });

    return void res.status(200).json({ message: "Verification code sent. 📩" });
  } catch (err) {
    return sendError(res, err);
  }
};

export const resendOtp: RequestHandler = requestOtp;

/* =========================================================
   VERIFY PHONE  (does NOT log the user in)
   ========================================================= */

export const verifyPhone: RequestHandler = async (req, res) => {
  try {
    const parsed = verifyOtpValidator.safeParse({
      ...req.body,
      purpose: "phone_verify",
    });
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    await verifyOtp(parsed.data.phone, OTP_PURPOSE.PHONE_VERIFY, parsed.data.code);

    const user = await getUserByPhoneService(parsed.data.phone);
    if (!user) return void res.status(404).json({ error: "User not found.", code: "USER_NOT_FOUND" });

    if (!user.isPhoneVerified) await updatePhoneVerificationService(user.id);

    return void res.status(200).json({ message: "Phone verified successfully. ✅" });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   VERIFY EMAIL  (keyed by email — purpose email_verify)
   ========================================================= */

const verifyEmailBody = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().length(6).regex(/^\d{6}$/),
});

export const verifyEmail: RequestHandler = async (req, res) => {
  try {
    const parsed = verifyEmailBody.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const email = parsed.data.email.toLowerCase();
    await verifyOtp(email, OTP_PURPOSE.EMAIL_VERIFY, parsed.data.code);

    const user = await getUserByEmailService(email);
    if (!user) return void res.status(404).json({ error: "User not found.", code: "USER_NOT_FOUND" });

    if (!user.isEmailVerified) await updateEmailVerificationService(user.id);

    return void res.status(200).json({ message: "Email verified successfully. ✅" });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   PASSWORD RESET
   ========================================================= */

export const passwordReset: RequestHandler = async (req, res) => {
  try {
    const parsed = passwordResetRequestValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { phone } = parsed.data;
    const user = await getUserByPhoneService(phone);

    if (!user || !user.email) {
      return void res
        .status(200)
        .json({ message: "If an account exists, a reset code has been sent." });
    }

    await issueAndSendOtp({
      key: phone,
      purpose: OTP_PURPOSE.PASSWORD_RESET,
      fullName: user.fullName,
      email: user.email,
      isPasswordReset: true,
    });

    return void res.status(200).json({ message: "Password reset code sent. 📩" });
  } catch (err) {
    return sendError(res, err);
  }
};

export const passwordResetConfirm: RequestHandler = async (req, res) => {
  try {
    const parsed = passwordResetConfirmValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { phone, code, newPassword } = parsed.data;
    await verifyOtp(phone, OTP_PURPOSE.PASSWORD_RESET, code);

    const user = await getUserByPhoneService(phone);
    if (!user) return void res.status(404).json({ error: "User not found.", code: "USER_NOT_FOUND" });

    await updateUserPasswordService(user.id, hashPassword(newPassword));
    await revokeAllUserSessionsService(user.id);
    clearAuthCookie(res);

    return void res.status(200).json({ message: "Password reset successful. 🔐" });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   SET PASSWORD  (requires existing session — see middleware)
   ========================================================= */

export const setPassword: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as Request & { user?: { id: string } }).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const parsed = setPasswordValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    await updateUserPasswordService(authUser.id, hashPassword(parsed.data.password));
    return void res.status(200).json({ message: "Password set successfully. ✅" });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   SESSION
   ========================================================= */

export const getMe: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as Request & { user?: { id: string } }).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const user = await getUserByIdService(authUser.id);
    if (!user || !user.isActive) {
      return void res.status(401).json({ error: "Your account is not active." });
    }

    return void res.status(200).json({
      message: "Profile fetched successfully ✅",
      user: {
        ...publicUser(user),
        bio: user.bio,
        trustTier: user.trustTier,
        karmaPoints: user.karmaPoints,
        loyaltyPoints: user.loyaltyPoints,
        ratingAvg: user.ratingAvg,
        ratingCount: user.ratingCount,
      },
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const logout: RequestHandler = async (req, res) => {
  try {
    const session = (req as Request & { session?: { id: string } }).session;
    if (session) await revokeSessionService(session.id);
    clearAuthCookie(res);
    return void res.status(200).json({ message: "Logged out successfully. 👋" });
  } catch (err) {
    return sendError(res, err);
  }
};

export const logoutAll: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as Request & { user?: { id: string } }).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });
    await revokeAllUserSessionsService(authUser.id);
    clearAuthCookie(res);
    return void res.status(200).json({ message: "Logged out on all devices. 👋" });
  } catch (err) {
    return sendError(res, err);
  }
};

export const mySessions: RequestHandler = async (req, res) => {
  try {
    const current = (req as Request & { session?: { id: string; userId: string } }).session;
    if (!current) return void res.status(401).json({ error: "Not authenticated." });

    const list = await getUserSessionsService(current.userId);
    return void res.status(200).json({
      message: "Active sessions fetched ✅",
      sessions: list.map((s) => ({
        id: s.id,
        ip: s.ip,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isCurrent: s.id === current.id,
      })),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

export const revokeSession: RequestHandler = async (req, res) => {
  try {
    const authUser = (req as Request & { user?: { id: string } }).user;
    if (!authUser) return void res.status(401).json({ error: "Not authenticated." });

    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    if (!id) return void res.status(400).json({ error: "Session id is required." });

    const list = await getUserSessionsService(authUser.id);
    if (!list.some((s) => s.id === id)) {
      return void res.status(404).json({ error: "Session not found." });
    }

    await revokeSessionService(id);
    return void res.status(200).json({ message: "Session revoked." });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   ADMIN  (must be mounted behind requireRole("admin"))
   ========================================================= */

export const registerAdmin: RequestHandler = async (req, res) => {
  try {
    const parsed = adminRegistrationValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { fullName, phone, email, password } = parsed.data;

    if (await getUserByPhoneService(phone)) {
      return void res.status(409).json({ error: "Phone already in use.", code: "USER_EXISTS" });
    }
    if (await getUserByEmailService(email)) {
      return void res.status(409).json({ error: "Email already in use.", code: "USER_EXISTS" });
    }

    // Admins created by another admin are trusted: mark email verified so
    // the email-verified login gate does not lock them out.
    const admin = await registerAdminUserService({
      fullName,
      phone,
      email,
      passwordHash: hashPassword(password),
      isPhoneVerified: false,
      isEmailVerified: true,
      isActive: true,
    });

    return void res.status(201).json({
      message: "Administrator registered successfully.",
      admin: publicUser(admin),
    });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   UNUSED (kept for backwards import compatibility)
   ========================================================= */

void MAX_OTP_ATTEMPTS;