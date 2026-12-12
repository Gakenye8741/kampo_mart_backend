// src/validators/auth.validator.ts

import { z } from "zod";

/* =========================================================
   SHARED PRIMITIVES
   ========================================================= */

const KENYAN_PHONE_REGEX = /^(?:254|\+254|0)?([17]\d{8})$/;

const kenyanPhone = z
  .string({ error: "Phone number is required" })
  .trim()
  .regex(KENYAN_PHONE_REGEX, "Invalid Kenyan phone number format")
  .transform((v) => {
    const digits = v.replace(/\D/g, "");
    if (digits.startsWith("254")) return digits;
    if (digits.startsWith("0")) return "254" + digits.slice(1);
    return "254" + digits;
  });

const password = z
  .string({ error: "Password is required" })
  .min(6, "Password must be at least 6 characters long")
  .max(100, "Password is too long");

const email = z
  .string()
  .trim()
  .email("Invalid email format")
  .toLowerCase();

/* =========================================================
   PUBLIC SIGNUP  (self-serve roles only)
   ========================================================= */

export const SELF_SERVE_ROLES = [
  "student",
  "business",
  "landlord",
  "brand",
] as const;

export const signupValidator = z
  .object({
    fullName: z
      .string({ error: "Full name is required" })
      .trim()
      .min(2, "Full name must be at least 2 characters long")
      .max(255, "Full name cannot exceed 255 characters"),

    phone: kenyanPhone,

    email: email.optional().nullable(),

    campusId: z
      .string()
      .uuid("Campus ID must be a valid UUID")
      .optional()
      .nullable(),

    role: z.enum(SELF_SERVE_ROLES).optional().default("student"),

    password: password.optional(),
  })
  .strict();

/* =========================================================
   OTP
   ========================================================= */

const otpPurpose = z
  .enum(["phone_verify", "email_verify", "password_reset"])
  .default("phone_verify");

const otpCode = z
  .string({ error: "OTP code is required" })
  .trim()
  .length(6, "OTP code must be exactly 6 digits")
  .regex(/^\d{6}$/, "OTP code must contain only digits");

export const requestOtpValidator = z
  .object({
    phone: kenyanPhone.optional(),
    email: email.optional(),
    purpose: otpPurpose,
  })
  .refine((v) => v.phone || v.email, {
    message: "Provide either phone or email",
    path: ["phone"],
  });

export const resendOtpValidator = requestOtpValidator;

export const verifyOtpValidator = z.object({
  phone: kenyanPhone,
  code: otpCode,
  purpose: otpPurpose,
});

/* =========================================================
   PASSWORD LOGIN / RESET
   ========================================================= */

export const loginWithPasswordValidator = z.object({
  identifier: z
    .string({ error: "Phone or email is required" })
    .trim()
    .min(1, "Phone or email is required"),
  password: z
    .string({ error: "Password is required" })
    .min(1, "Password is required"),
});

export const setPasswordValidator = z.object({ password });

export const passwordResetRequestValidator = z.object({ phone: kenyanPhone });

export const passwordResetConfirmValidator = z.object({
  phone: kenyanPhone,
  code: otpCode,
  newPassword: password,
});

/* =========================================================
   PROFILE UPDATES
   ========================================================= */

export const insertUserSchema = signupValidator;

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters long")
      .max(255, "Full name cannot exceed 255 characters")
      .optional(),
    avatarUrl: z.string().url("Avatar URL must be a valid URL").optional().nullable(),
    bio: z.string().trim().max(500, "Bio cannot exceed 500 characters").optional().nullable(),
    campusId: z.string().uuid("Campus ID must be a valid UUID").optional(),
  })
  .strict();

export const updateAdminUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(255).optional(),
    phone: kenyanPhone.optional(),
    email: email.optional().nullable(),
    password: password.optional(),
    campusId: z.string().uuid().optional().nullable(),
    avatarUrl: z.string().url().optional().nullable(),
    bio: z.string().trim().max(500).optional().nullable(),
    isPhoneVerified: z.boolean().optional(),
    isEmailVerified: z.boolean().optional(),
    isActive: z.boolean().optional(),
    trustTier: z
      .enum(["new_member", "member", "trusted_trader", "campus_legend"])
      .optional(),
    karmaPoints: z.number().int().min(0).optional(),
    loyaltyPoints: z.number().int().min(0).optional(),
  })
  .strict();

/* =========================================================
   ADMIN-ONLY VALIDATORS
   ========================================================= */

export const adminRegistrationValidator = z
  .object({
    fullName: z.string({ error: "Full name is required" }).trim().min(2).max(255),
    phone: kenyanPhone,
    email: email,
    password: z
      .string({ error: "Password is required" })
      .min(8, "Admin password must be at least 8 characters long")
      .max(100, "Password is too long"),
  })
  .strict();

export const adminRoleChangeSchema = z
  .object({
    userId: z.string().uuid(),
    role: z.enum([
      "student",
      "business",
      "landlord",
      "brand",
      "ambassador",
      "admin",
    ]),
  })
  .strict();

/* =========================================================
   TYPE EXPORTS
   ========================================================= */

export type TSignup = z.infer<typeof signupValidator>;
export type TRequestOtp = z.infer<typeof requestOtpValidator>;
export type TResendOtp = z.infer<typeof resendOtpValidator>;
export type TVerifyOtp = z.infer<typeof verifyOtpValidator>;
export type TLoginWithPassword = z.infer<typeof loginWithPasswordValidator>;
export type TSetPassword = z.infer<typeof setPasswordValidator>;
export type TPasswordResetRequest = z.infer<typeof passwordResetRequestValidator>;
export type TPasswordResetConfirm = z.infer<typeof passwordResetConfirmValidator>;
export type TInsertUserInput = z.infer<typeof insertUserSchema>;
export type TUpdateProfile = z.infer<typeof updateProfileSchema>;
export type TUpdateAdminUser = z.infer<typeof updateAdminUserSchema>;
export type TAdminRegistration = z.infer<typeof adminRegistrationValidator>;
export type TAdminRoleChange = z.infer<typeof adminRoleChangeSchema>;