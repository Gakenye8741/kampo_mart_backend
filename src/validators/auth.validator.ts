// src/validators/auth.validator.ts

import { z } from "zod";

/* =========================================================
   BASE VALIDATORS
   ========================================================= */

export const signupValidator = z.object({
    fullName: z
        .string({ error: "Full name is required" })
        .trim()
        .min(2, "Full name must be at least 2 characters long")
        .max(255, "Full name cannot exceed 255 characters"),

    phone: z
        .string({ error: "Phone number is required" })
        .trim()
        .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format"),

    email: z
        .string()
        .trim()
        .email("Invalid email format")
        .toLowerCase()
        .optional()
        .nullable(),

    campusId: z
        .string({ error: "Campus is required" })
        .uuid("Campus ID must be a valid UUID").optional()
        .nullable(),

    role: z
        .enum(["student", "business", "landlord", "brand", "ambassador","admin"])
        .default("student"),

    password: z
        .string()
        .min(6, "Password must be at least 6 characters long")
        .max(100, "Password is too long")
        .optional(),
});

export const requestOtpValidator = z.object({
    phone: z
        .string({ error: "Phone number is required" })
        .trim()
        .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format"),

    purpose: z
        .enum(["login", "password_reset", "phone_verify"])
        .default("login"),
});

export const resendOtpValidator = z.object({
    phone: z
        .string({ error: "Phone number is required" })
        .trim()
        .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format"),

    purpose: z
        .enum(["login", "password_reset", "phone_verify"])
        .default("login"),
});

export const verifyOtpValidator = z.object({
    phone: z
        .string({ error: "Phone number is required" })
        .trim()
        .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format"),

    code: z
        .string({ error: "OTP code is required" })
        .trim()
        .length(6, "OTP code must be exactly 6 digits")
        .regex(/^\d{6}$/, "OTP code must contain only digits"),

    purpose: z
        .enum(["login", "password_reset", "phone_verify"])
        .default("login"),
});

export const loginWithPasswordValidator = z.object({
    identifier: z
        .string({ error: "Phone or email is required" })
        .trim()
        .min(1, "Phone or email is required"),

    password: z
        .string({ error: "Password is required" })
        .min(1, "Password is required"),
});

export const setPasswordValidator = z.object({
    password: z
        .string({ error: "Password is required" })
        .min(6, "Password must be at least 6 characters long")
        .max(100, "Password is too long"),
});

export const passwordResetRequestValidator = z.object({
    phone: z
        .string({ error: "Phone number is required" })
        .trim()
        .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format"),
});

export const passwordResetConfirmValidator = z.object({
    phone: z
        .string({ error: "Phone number is required" })
        .trim()
        .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format"),

    code: z
        .string({ error: "OTP code is required" })
        .trim()
        .length(6, "OTP code must be exactly 6 digits")
        .regex(/^\d{6}$/, "OTP code must contain only digits"),

    newPassword: z
        .string({ error: "New password is required" })
        .min(6, "New password must be at least 6 characters long")
        .max(100, "New password is too long"),
});

/* =========================================================
   USER CONTROLLER SCHEMAS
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

        avatarUrl: z
            .string()
            .url("Avatar URL must be a valid URL")
            .optional()
            .nullable(),

        bio: z
            .string()
            .trim()
            .max(500, "Bio cannot exceed 500 characters")
            .optional()
            .nullable(),

        campusId: z
            .string()
            .uuid("Campus ID must be a valid UUID")
            .optional(),
    })
    .strict();

export const updateAdminUserSchema = z
    .object({
        fullName: z
            .string()
            .trim()
            .min(2, "Full name must be at least 2 characters long")
            .max(255, "Full name cannot exceed 255 characters")
            .optional(),

        phone: z
            .string()
            .trim()
            .regex(/^(?:254|\+254|0)?([17]\d{8})$/, "Invalid Kenyan phone number format")
            .optional(),

        email: z
            .string()
            .trim()
            .email("Invalid email format")
            .toLowerCase()
            .optional()
            .nullable(),

        password: z
            .string()
            .min(6, "Password must be at least 6 characters long")
            .max(100, "Password is too long")
            .optional(),

        role: z
            .enum(["student", "business", "landlord", "brand", "admin", "ambassador"])
            .optional(),

        campusId: z
            .string()
            .uuid("Campus ID must be a valid UUID")
            .optional()
            .nullable(),

        avatarUrl: z
            .string()
            .url("Avatar URL must be a valid URL")
            .optional()
            .nullable(),

        bio: z
            .string()
            .trim()
            .max(500, "Bio cannot exceed 500 characters")
            .optional()
            .nullable(),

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
   ADMIN REGISTRATION
   ========================================================= */


export const adminRegistrationValidator = z
  .object({
    fullName: z
      .string({ error: "Full name is required" })
      .trim()
      .min(2, "Full name must be at least 2 characters long")
      .max(255, "Full name cannot exceed 255 characters"),

    phone: z
      .string({ error: "Phone number is required" })
      .trim()
      .regex(
        /^(?:254|\+254|0)?([17]\d{8})$/,
        "Invalid Kenyan phone number format"
      ),

    email: z
      .string({ error: "Email is required" })
      .trim()
      .email("Invalid email format")
      .toLowerCase(),

    password: z
      .string({ error: "Password is required" })
      .min(8, "Admin password must be at least 8 characters long")
      .max(100, "Password is too long"),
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