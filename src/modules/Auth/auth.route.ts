// src/routes/auth.routes.ts
import { Router } from "express";
import {
  signup,
  requestOtp,
  resendOtp,
  verifyOtp,
  login,
  logout,
  getMe,
  mySessions,
  passwordReset,
  passwordResetConfirm,
  setPassword,
  verifyEmail,
  registerAdmin,
} from "./auth.controller";

const authRouter = Router();

authRouter.post("/signup", signup);
authRouter.post("/otp/request", requestOtp);
authRouter.post("/otp/resend", resendOtp);
authRouter.post("/otp/verify", verifyOtp);

authRouter.post("/login", login);
authRouter.post("/logout", logout);
authRouter.get("/me", getMe);
authRouter.get("/sessions", mySessions);

authRouter.post("/password/reset", passwordReset);
authRouter.post("/password/reset/confirm", passwordResetConfirm);
authRouter.post("/password/set", setPassword);

authRouter.post("/email/verify", verifyEmail);

authRouter.post("/admin/register", registerAdmin);

export default authRouter;