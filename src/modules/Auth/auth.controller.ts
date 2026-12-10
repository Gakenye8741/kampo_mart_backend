// src/controllers/auth.controller.ts

import { RequestHandler } from "express";
import crypto from "crypto";
import {
  getUserByPhoneService,
  getUserByEmailService,
  getUserByIdService,
  registerUserService,
  updateLastLoginService,
  updatePhoneVerificationService,
  updateEmailVerificationService,
  updateUserPasswordService,
  invalidateActiveOtpsService,
  createOtpService,
  incrementOtpAttemptsService,
  consumeOtpService,
  getActiveOtpService,
  createSessionService,
  revokeSessionService,
  revokeAllUserSessionsService,
  getActiveSessionByTokenHashService,
  getUserSessionsService,
  registerAdminUserService,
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

/* =========================================================
   CONSTANTS & UTILS
   ========================================================= */

const SESSION_COOKIE_NAME = "kmp_session";
const SESSION_DURATION_DAYS = 30;
const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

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
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(candidate, "hex"));
};

const generateOtpCode = (): string =>
  Math.floor(100000 + Math.random() * 900000).toString();

const generateSessionToken = (): string => crypto.randomBytes(32).toString("hex");

const setAuthCookie = (res: any, token: string, expiresAt: Date): void => {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "strict" : "lax",
    maxAge: expiresAt.getTime() - Date.now(),
    path: "/",
  });
};

const clearAuthCookie = (res: any): void => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: "/" });
};

const otpExpiresAt = (): Date =>
  new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

/* =========================================================
   SIGNUP
   ========================================================= */

export const signup: RequestHandler = async (req, res) => {
  try {
    const parseResult = signupValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { fullName, phone, email, campusId, role, password } = parseResult.data;

    if (!email) {
      res.status(400).json({
        error: "Please provide an email so we can send you a verification code.",
      });
      return;
    }

    const existingByPhone = await getUserByPhoneService(phone);
    if (existingByPhone) {
      res.status(409).json({
        error: "An account with this phone number already exists. Please log in instead.",
      });
      return;
    }

    const existingByEmail = await getUserByEmailService(email);
    if (existingByEmail) {
      res.status(409).json({
        error: "An account with this email already exists. Please log in instead.",
      });
      return;
    }

    const newUserPayload = {
      fullName,
      phone,
      email,
      campusId,
      role,
      passwordHash: password ? hashPassword(password) : null,
      isPhoneVerified: false,
      isEmailVerified: false,
      isActive: true,
    };

    const newUser = await registerUserService(newUserPayload);

    // Create OTP
    await invalidateActiveOtpsService(phone, "login");
    const otpCode = generateOtpCode();
    await createOtpService({
      phone,
      codeHash: hashString(otpCode),
      purpose: "login",
      expiresAt: otpExpiresAt(),
    });

    // Send OTP email
    try {
      const emailSent = await sendOtpEmail(email, fullName, otpCode);
      if (!emailSent) {
        console.warn(`[SIGNUP EMAIL WARNING] Could not deliver OTP email to ${email}`);
      }
    } catch (mailError: any) {
      console.error(
        `[MAILER FAILURE] Failed to send OTP email to ${email}:`,
        mailError?.message ?? mailError
      );
    }

    // Welcome email (best-effort, non-blocking)
    try {
      await sendWelcomeEmail(email, fullName);
    } catch (mailError: any) {
      console.error(
        `[MAILER FAILURE] Failed to send welcome email to ${email}:`,
        mailError?.message ?? mailError
      );
    }

    res.status(201).json({
      message: `Welcome to KampoMarket, ${fullName}! 🎉 Check your email for your verification code.`,
      user: {
        id: newUser.id,
        fullName: newUser.fullName,
        phone: newUser.phone,
        email: newUser.email,
        campusId: newUser.campusId,
        role: newUser.role,
        isPhoneVerified: newUser.isPhoneVerified,
      },
    });
  } catch (error: any) {
    console.error("[SIGNUP ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to create your account" });
  }
};

/* =========================================================
   ADMIN REGISTRATION
   ========================================================= */

export const registerAdmin: RequestHandler = async (req, res) => {
  try {
    // 1. Authenticate the requesting admin using the existing cookie.
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as
      | string
      | undefined;

    if (!rawToken) {
      res.status(401).json({
        error: "Authentication required. Please log in first.",
      });
      return;
    }

    const session = await getActiveSessionByTokenHashService(
      hashString(rawToken)
    );

    if (!session) {
      res.status(401).json({
        error: "Your session has expired. Please log in again.",
      });
      return;
    }

    // 2. Confirm that the requesting user is an active admin.
    const requestingUser = await getUserByIdService(session.userId);

    if (!requestingUser || !requestingUser.isActive) {
      res.status(403).json({
        error: "Your account is not authorized to perform this action.",
      });
      return;
    }

    if (requestingUser.role !== "admin") {
      res.status(403).json({
        error: "Only administrators can register other administrators.",
      });
      return;
    }

    // 3. Validate registration data.
    const parseResult = adminRegistrationValidator.safeParse(req.body);

    if (!parseResult.success) {
      res.status(400).json({
        error: parseResult.error.issues,
      });
      return;
    }

    const {
      fullName,
      phone,
      email,
      password,
    } = parseResult.data;

    // 4. Check duplicate phone number.
    const existingByPhone = await getUserByPhoneService(phone);

    if (existingByPhone) {
      res.status(409).json({
        error: "An account with this phone number already exists.",
      });
      return;
    }

    // 5. Check duplicate email.
    const existingByEmail = await getUserByEmailService(email);

    if (existingByEmail) {
      res.status(409).json({
        error: "An account with this email already exists.",
      });
      return;
    }

    // 6. Create the administrator.
    const newAdmin = await registerAdminUserService({
      fullName,
      phone,
      email,
      
      passwordHash: hashPassword(password),
      isPhoneVerified: false,
      isEmailVerified: false,
      isActive: true,
    });

    // 7. Generate the initial verification OTP.
    await invalidateActiveOtpsService(phone, "login");

    const otpCode = generateOtpCode();

    await createOtpService({
      phone,
      codeHash: hashString(otpCode),
      purpose: "login",
      expiresAt: otpExpiresAt(),
    });

    // 8. Send verification email.
    try {
      await sendOtpEmail(email, fullName, otpCode);
    } catch (mailError: any) {
      console.error(
        `[ADMIN MAILER FAILURE] Failed to send OTP to ${email}:`,
        mailError?.message ?? mailError
      );
    }

    // 9. Return administrator details without password hash.
    res.status(201).json({
      message: "Administrator registered successfully. Check your email for the verification code.",
      admin: {
        id: newAdmin.id,
        fullName: newAdmin.fullName,
        phone: newAdmin.phone,
        email: newAdmin.email,
        role: newAdmin.role,
        campusId: newAdmin.campusId,
        isPhoneVerified: newAdmin.isPhoneVerified,
        isEmailVerified: newAdmin.isEmailVerified,
      },
    });
  } catch (error: any) {
    console.error("[ADMIN REGISTRATION ERROR]", error);

    res.status(500).json({
      error: "Failed to register administrator.",
    });
  }
};

/* =========================================================
   REQUEST OTP (send fresh code)
   ========================================================= */

export const requestOtp: RequestHandler = async (req, res) => {
  try {
    const parseResult = requestOtpValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { phone, purpose } = parseResult.data;

    const user = await getUserByPhoneService(phone);
    if (!user) {
      // Don't leak existence — same response either way
      res.status(200).json({
        message: "If an account exists for this phone, a verification code has been sent. 📩",
      });
      return;
    }

    if (!user.email) {
      res.status(400).json({
        error: "This account has no email on file. Please contact support.",
      });
      return;
    }

    await invalidateActiveOtpsService(phone, purpose);
    const otpCode = generateOtpCode();
    await createOtpService({
      phone,
      codeHash: hashString(otpCode),
      purpose,
      expiresAt: otpExpiresAt(),
    });

    try {
      if (purpose === "password_reset") {
        await sendPasswordResetEmail(user.email, user.fullName, otpCode);
      } else {
        await sendOtpEmail(user.email, user.fullName, otpCode);
      }
    } catch (mailError: any) {
      console.error(
        `[MAILER FAILURE] Failed to send OTP email to ${user.email}:`,
        mailError?.message ?? mailError
      );
      res.status(500).json({
        error: "We could not send your verification code. Please try again in a moment.",
      });
      return;
    }

    res.status(200).json({
      message:
        purpose === "password_reset"
          ? "Password reset code sent. Check your email. 📩"
          : "Verification code sent. Check your email. 📩",
    });
  } catch (error: any) {
    console.error("[REQUEST OTP ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to send verification code" });
  }
};

/* =========================================================
   RESEND OTP
   ========================================================= */

export const resendOtp: RequestHandler = async (req, res) => {
  try {
    const parseResult = resendOtpValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { phone, purpose } = parseResult.data;

    const user = await getUserByPhoneService(phone);
    if (!user || !user.email) {
      res.status(200).json({
        message: "If an account exists for this phone, a verification code has been sent. 📩",
      });
      return;
    }

    await invalidateActiveOtpsService(phone, purpose);
    const otpCode = generateOtpCode();
    await createOtpService({
      phone,
      codeHash: hashString(otpCode),
      purpose,
      expiresAt: otpExpiresAt(),
    });

    try {
      if (purpose === "password_reset") {
        await sendPasswordResetEmail(user.email, user.fullName, otpCode);
      } else {
        await sendOtpEmail(user.email, user.fullName, otpCode);
      }
    } catch (mailError: any) {
      console.error(
        `[MAILER FAILURE] Failed to resend OTP email to ${user.email}:`,
        mailError?.message ?? mailError
      );
      res.status(500).json({
        error: "We could not resend your verification code. Please try again shortly.",
      });
      return;
    }

    res.status(200).json({ message: "Verification code resent successfully. 📩" });
  } catch (error: any) {
    console.error("[RESEND OTP ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to resend verification code" });
  }
};

/* =========================================================
   VERIFY OTP → LOGIN
   ========================================================= */

export const verifyOtp: RequestHandler = async (req, res) => {
  try {
    const parseResult = verifyOtpValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { phone, code } = parseResult.data;

    const record = await getActiveOtpService(phone, parseResult.data.purpose ?? "login");
    if (!record) {
      res.status(404).json({
        error: "No active verification code found. Please request a new one.",
      });
      return;
    }

    if (record.expiresAt < new Date()) {
      res.status(400).json({
        error: "Your verification code has expired. Please request a new one.",
      });
      return;
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      res.status(429).json({
        error: "Too many incorrect attempts. Please request a new code.",
      });
      return;
    }

    if (hashString(code) !== record.codeHash) {
      await incrementOtpAttemptsService(record.id, record.attempts);
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - (record.attempts + 1));
      res.status(400).json({
        error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      });
      return;
    }

    await consumeOtpService(record.id);

    const user = await getUserByPhoneService(phone);
    if (!user) {
      res.status(404).json({ error: "User no longer exists. Please sign up again." });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: "This account has been deactivated. Contact support." });
      return;
    }

    if (!user.isPhoneVerified) {
      await updatePhoneVerificationService(user.id);
    }

    await updateLastLoginService(user.id);

    // Create a session + set cookie
    const rawToken = generateSessionToken();
    const expiresAt = new Date(
      Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000
    );
    await createSessionService({
      userId: user.id,
      tokenHash: hashString(rawToken),
      expiresAt,
    });
    setAuthCookie(res, rawToken, expiresAt);

    res.status(200).json({
      message: `Welcome back, ${user.fullName.split(" ")[0]}! 👋`,
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: user.role,
        campusId: user.campusId,
        avatarUrl: user.avatarUrl,
        isPhoneVerified: true,
      },
    });
  } catch (error: any) {
    console.error("[VERIFY OTP ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to verify your code" });
  }
};

/* =========================================================
   LOGIN (password)
   ========================================================= */

export const login: RequestHandler = async (req, res) => {
  try {
    const parseResult = loginWithPasswordValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { identifier, password } = parseResult.data;

    let user = await getUserByPhoneService(identifier);
    if (!user) user = await getUserByEmailService(identifier);

    if (!user) {
      res.status(401).json({ error: "Invalid phone/email or password." });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({ error: "This account has been deactivated. Contact support." });
      return;
    }

    if (!user.passwordHash) {
      res.status(400).json({
        error: "Password login is not set up for this account. Use the verification code instead.",
      });
      return;
    }

    const ok = verifyPassword(password, user.passwordHash);
    if (!ok) {
      res.status(401).json({ error: "Invalid phone/email or password." });
      return;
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
    });
    setAuthCookie(res, rawToken, expiresAt);

    res.status(200).json({
      message: `Welcome back, ${user.fullName.split(" ")[0]}! 👋`,
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: user.role,
        campusId: user.campusId,
        avatarUrl: user.avatarUrl,
      },
    });
  } catch (error: any) {
    console.error("[LOGIN ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to log you in" });
  }
};

/* =========================================================
   LOGOUT
   ========================================================= */

export const logout: RequestHandler = async (req, res) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;

    if (rawToken) {
      const session = await getActiveSessionByTokenHashService(hashString(rawToken));
      if (session) {
        await revokeSessionService(session.id);
      }
    }

    clearAuthCookie(res);
    res.status(200).json({ message: "Logged out successfully. 👋" });
  } catch (error: any) {
    console.error("[LOGOUT ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to log out" });
  }
};

/* =========================================================
   GET ME
   ========================================================= */

export const getMe: RequestHandler = async (req, res) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      res.status(401).json({ error: "Not authenticated. Please log in." });
      return;
    }

    const session = await getActiveSessionByTokenHashService(hashString(rawToken));
    if (!session) {
      res.status(401).json({ error: "Session expired. Please log in again." });
      return;
    }

    const user = await getUserByIdService(session.userId);
    if (!user || !user.isActive) {
      res.status(401).json({ error: "Your account is no longer active." });
      return;
    }

    res.status(200).json({
      message: "Profile fetched successfully ✅",
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: user.role,
        campusId: user.campusId,
        avatarUrl: user.avatarUrl,
        bio: user.bio,
        isPhoneVerified: user.isPhoneVerified,
        isEmailVerified: user.isEmailVerified,
        trustTier: user.trustTier,
        karmaPoints: user.karmaPoints,
        loyaltyPoints: user.loyaltyPoints,
        ratingAvg: user.ratingAvg,
        ratingCount: user.ratingCount,
      },
    });
  } catch (error: any) {
    console.error("[GET ME ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to load your profile" });
  }
};

/* =========================================================
   LIST MY SESSIONS
   ========================================================= */

export const mySessions: RequestHandler = async (req, res) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      res.status(401).json({ error: "Not authenticated." });
      return;
    }

    const current = await getActiveSessionByTokenHashService(hashString(rawToken));
    if (!current) {
      res.status(401).json({ error: "Session expired." });
      return;
    }

    const sessions = await getUserSessionsService(current.userId);

    res.status(200).json({
      message: "Active sessions fetched successfully ✅",
      sessions: sessions.map((s) => ({
        id: s.id,
        ip: s.ip,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isCurrent: s.id === current.id,
      })),
    });
  } catch (error: any) {
    console.error("[MY SESSIONS ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to load sessions" });
  }
};

/* =========================================================
   PASSWORD RESET — REQUEST
   ========================================================= */

export const passwordReset: RequestHandler = async (req, res) => {
  try {
    const parseResult = passwordResetRequestValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { phone } = parseResult.data;
    const user = await getUserByPhoneService(phone);

    // Don't leak whether an account exists
    if (!user || !user.email) {
      res.status(200).json({
        message: "If an account exists for this phone, a reset code has been sent. 📩",
      });
      return;
    }

    await invalidateActiveOtpsService(phone, "password_reset");
    const otpCode = generateOtpCode();
    await createOtpService({
      phone,
      codeHash: hashString(otpCode),
      purpose: "password_reset",
      expiresAt: otpExpiresAt(),
    });

    try {
      await sendPasswordResetEmail(user.email, user.fullName, otpCode);
    } catch (mailError: any) {
      console.error(
        `[MAILER FAILURE] Failed to send reset email to ${user.email}:`,
        mailError?.message ?? mailError
      );
      res.status(500).json({
        error: "We could not send your reset code. Please try again shortly.",
      });
      return;
    }

    res.status(200).json({ message: "Password reset code sent. Check your email. 📩" });
  } catch (error: any) {
    console.error("[PASSWORD RESET REQUEST ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to send reset code" });
  }
};

/* =========================================================
   PASSWORD RESET — CONFIRM
   ========================================================= */

export const passwordResetConfirm: RequestHandler = async (req, res) => {
  try {
    const parseResult = passwordResetConfirmValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { phone, code, newPassword } = parseResult.data;

    const record = await getActiveOtpService(phone, "password_reset");
    if (!record) {
      res.status(404).json({
        error: "No active reset code found. Please request a new one.",
      });
      return;
    }

    if (record.expiresAt < new Date()) {
      res.status(400).json({
        error: "Your reset code has expired. Please request a new one.",
      });
      return;
    }

    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      res.status(429).json({
        error: "Too many incorrect attempts. Please request a new code.",
      });
      return;
    }

    if (hashString(code) !== record.codeHash) {
      await incrementOtpAttemptsService(record.id, record.attempts);
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - (record.attempts + 1));
      res.status(400).json({
        error: `Incorrect reset code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      });
      return;
    }

    await consumeOtpService(record.id);

    const user = await getUserByPhoneService(phone);
    if (!user) {
      res.status(404).json({ error: "User no longer exists." });
      return;
    }

    await updateUserPasswordService(user.id, hashPassword(newPassword));

    // Kill all sessions — a password change should log out everywhere
    await revokeAllUserSessionsService(user.id);
    clearAuthCookie(res);

    res.status(200).json({
      message: "Password reset successful. You can now log in with your new password. 🔐",
    });
  } catch (error: any) {
    console.error("[PASSWORD RESET CONFIRM ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to reset password" });
  }
};

/* =========================================================
   SET PASSWORD (for OTP-only signups)
   ========================================================= */

export const setPassword: RequestHandler = async (req, res) => {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      res.status(401).json({ error: "Not authenticated. Please log in first." });
      return;
    }

    const session = await getActiveSessionByTokenHashService(hashString(rawToken));
    if (!session) {
      res.status(401).json({ error: "Session expired. Please log in again." });
      return;
    }

    const parseResult = setPasswordValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { password } = parseResult.data;
    const user = await getUserByIdService(session.userId);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    await updateUserPasswordService(user.id, hashPassword(password));

    res.status(200).json({ message: "Password set successfully. ✅" });
  } catch (error: any) {
    console.error("[SET PASSWORD ERROR]", error);
    res.status(500).json({ error: error.message || "Failed to set password" });
  }
};

/* =========================================================
   VERIFY EMAIL (extra — used to confirm an email change)
   ========================================================= */

export const verifyEmail: RequestHandler = async (req, res) => {
  try {
    const parseResult = verifyOtpValidator.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues });
      return;
    }

    const { phone, code } = parseResult.data;

    const record = await getActiveOtpService(phone, "phone_verify");
    if (!record) {
      res.status(404).json({ error: "No active verification code. Request a new one." });
      return;
    }

    if (record.expiresAt < new Date()) {
      res.status(400).json({ error: "Code expired. Please request a new one." });
      return;
    }

    if (hashString(code) !== record.codeHash) {
      await incrementOtpAttemptsService(record.id, record.attempts);
      res.status(400).json({ error: "Incorrect verification code." });
      return;
    }

    await consumeOtpService(record.id);

    const user = await getUserByPhoneService(phone);
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    await updateEmailVerificationService(user.id);

    res.status(200).json({ message: "Email verified successfully. ✅" });
  } catch (error: any) {
    console.error("[VERIFY EMAIL ERROR]", error);
    res.status(500).json({ error: error.message || "Email verification failed" });
  }
};

