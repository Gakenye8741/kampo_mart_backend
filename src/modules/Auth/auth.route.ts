// src/routes/auth.routes.ts
import { Router } from "express";
import {
  signup,
  login,
  requestOtp,
  resendOtp,
  verifyPhone,
  verifyEmail,
  passwordReset,
  passwordResetConfirm,
  setPassword,
  logout,
  logoutAll,
  getMe,
  mySessions,
  revokeSession,
  registerAdmin,
} from "./auth.controller";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";

const authRouter = Router();

/* =========================================================
   PUBLIC  (no session required)
   ========================================================= */

authRouter.post("/signup", signup);
authRouter.post("/login", login);

// OTP: verification only — never logs the user in
authRouter.post("/otp/request", requestOtp);
authRouter.post("/otp/resend", resendOtp);
authRouter.post("/verify/phone", verifyPhone);
authRouter.post("/verify/email", verifyEmail);

// Password reset (no session — proves identity with OTP)
authRouter.post("/password/reset", passwordReset);
authRouter.post("/password/reset/confirm", passwordResetConfirm);

/* =========================================================
   AUTHENTICATED  (valid session required)
   ========================================================= */

authRouter.get("/me", requireAuth, getMe);
authRouter.post("/logout", requireAuth, logout);
authRouter.post("/logout/all", requireAuth, logoutAll);

authRouter.get("/sessions", requireAuth, mySessions);
authRouter.post("/sessions/:id/revoke", requireAuth, revokeSession);

authRouter.post("/password/set", requireAuth, setPassword);

/* =========================================================
   ADMIN  (session + role = admin)
   ========================================================= */

authRouter.post(
  "/admin/register",
  requireAuth,
  requireRole("admin"),
  registerAdmin
);

export default authRouter;