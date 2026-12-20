// verifications.validator.ts
import { z } from "zod";
import {
  verificationTypeEnum,
  verificationStatusEnum,
} from "../drizzle/schema";

/* =========================================================
   REUSABLE VALIDATION HELPERS
   ========================================================= */

export const verificationIdSchema = z
  .string()
  .uuid("Invalid verification ID");

export const userIdSchema = z.string().uuid("Invalid user ID");

/**
 * Verification types.
 * Mirrors the `verification_type` pgEnum:
 * student, seller, business, landlord, brand.
 */
export const verificationTypeSchema = z.enum(verificationTypeEnum.enumValues, {
  error: "Invalid verification type",
});

/**
 * Verification statuses.
 * Mirrors the `verification_status` pgEnum:
 * pending, approved, rejected, expired.
 */
export const verificationStatusSchema = z.enum(
  verificationStatusEnum.enumValues,
  { error: "Invalid verification status" }
);

/* ---------------------- Text fields ---------------------- */

/**
 * The business being verified (business verification only).
 * Ownership is checked in the service, never trusted from the client.
 */
const businessIdSchema = z
  .string()
  .uuid("Business ID must be a valid UUID");

const businessNameSchema = z
  .string()
  .trim()
  .min(2, "Business name must contain at least 2 characters")
  .max(255, "Business name cannot exceed 255 characters")
  .nullable()
  .optional();

const idNumberSchema = z
  .string()
  .trim()
  .min(3, "ID number must contain at least 3 characters")
  .max(80, "ID number cannot exceed 80 characters")
  .nullable()
  .optional();

const documentTypeSchema = z
  .string()
  .trim()
  .min(2, "Document type must contain at least 2 characters")
  .max(80, "Document type cannot exceed 80 characters");

const rejectionReasonSchema = z
  .string()
  .trim()
  .min(5, "Please provide at least 5 characters explaining the rejection")
  .max(1000, "Reason cannot exceed 1000 characters");

/* ---------------------- Document URLs ---------------------- */

const isHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

const documentUrlSchema = z
  .string()
  .trim()
  .refine(isHttpUrl, "Please provide a valid http(s) URL");

/* ---------------------- Documents ---------------------- */

const MAX_VERIFICATION_DOCUMENTS = 5;

const verificationDocumentInputSchema = z
  .object({
    documentType: documentTypeSchema,
    fileUrl: documentUrlSchema,
  })
  .strict();

const verificationDocumentsArraySchema = z
  .array(verificationDocumentInputSchema)
  .max(
    MAX_VERIFICATION_DOCUMENTS,
    `You can upload at most ${MAX_VERIFICATION_DOCUMENTS} documents`
  )
  .refine(
    (docs) => docs.length > 0,
    "At least one verification document is required"
  );

/* ---------------------- Query helpers ---------------------- */

const paginationSchema = z.object({
  page: z.coerce
    .number()
    .int("Page must be an integer")
    .min(1, "Page must be at least 1")
    .default(1),
  limit: z.coerce
    .number()
    .int("Limit must be an integer")
    .min(1, "Limit must be at least 1")
    .max(100, "Limit cannot exceed 100")
    .default(20),
});

const sortOrderSchema = z.enum(["asc", "desc"]);

/* =========================================================
   VERIFICATION — CREATE (USER)
   ========================================================= */

/**
 * Creates a verification request.
 *
 * - userId is NEVER accepted from the client; the controller sets
 *   it from the authenticated user.
 * - status, reviewedById, reviewedAt, rejectionReason and expiresAt
 *   are server-controlled.
 * - At least one document must be attached.
 * - businessId is required when type is "business" so the request is
 *   tied to one specific business (a user can own several).
 */
export const createVerificationValidator = z
  .object({
    type: verificationTypeSchema,
    businessId: businessIdSchema.optional(),
    businessName: businessNameSchema,
    idNumber: idNumberSchema,
    documents: verificationDocumentsArraySchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === "business" && !data.businessId) {
      ctx.addIssue({
        code: "custom",
        path: ["businessId"],
        message: "businessId is required for business verification",
      });
    }
  });

/* =========================================================
   VERIFICATION — REVIEW (ADMIN)
   ========================================================= */

/**
 * Admin approves or rejects a pending request.
 * A rejection reason is required when the status is "rejected".
 */
export const reviewVerificationValidator = z
  .object({
    status: z.enum(["approved", "rejected"], {
      error: "Status must be either approved or rejected",
    }),
    rejectionReason: rejectionReasonSchema.optional(),
  })
  .strict()
  .refine(
    (data) => {
      if (data.status === "rejected" && !data.rejectionReason) {
        return false;
      }
      return true;
    },
    {
      message: "A reason is required when rejecting a verification",
      path: ["rejectionReason"],
    }
  );

/* =========================================================
   VERIFICATION — PARAM VALIDATION
   ========================================================= */

export const verificationIdValidator = z
  .object({ id: verificationIdSchema })
  .strict();

/* =========================================================
   VERIFICATION — LIST / QUERY
   ========================================================= */

/**
 * Admin dashboard queue and user history.
 */
const verificationListBaseShape = {
  userId: userIdSchema.optional(),
  type: verificationTypeSchema.optional(),
  status: verificationStatusSchema.optional(),
  page: paginationSchema.shape.page,
  limit: paginationSchema.shape.limit,
  sortOrder: sortOrderSchema.default("desc"),
};

/**
 * Full verification list (admin dashboards).
 */
export const listVerificationsValidator = z
  .object(verificationListBaseShape)
  .strict();

/**
 * User's own verification history.
 * userId is never accepted from the client.
 */
export const listMyVerificationsValidator = z
  .object({
    type: verificationTypeSchema.optional(),
    status: verificationStatusSchema.optional(),
    page: paginationSchema.shape.page,
    limit: paginationSchema.shape.limit,
    sortOrder: sortOrderSchema.default("desc"),
  })
  .strict();

/* =========================================================
   VERIFICATION — STATUS / EXPIRY
   ========================================================= */

/**
 * Admin forces a verification to expire.
 * Used when documents expire (e.g. student ID) or when a business
 * shuts down.
 */
export const expireVerificationValidator = z
  .object({
    reason: rejectionReasonSchema.optional(),
  })
  .strict();

/**
 * Admin revokes an approved verification.
 * Example: verification was granted by mistake or the user
 * violated policy. The verified badge is removed from the
 * user's Service Providers at the same time.
 */
export const revokeVerificationValidator = z
  .object({
    reason: rejectionReasonSchema,
  })
  .strict();

/* =========================================================
   VERIFICATION — RESUBMISSION
   ========================================================= */

/**
 * After a rejection, a user can resubmit with new documents.
 * (Treated as a fresh verification request under the hood.)
 */
export const resubmitVerificationValidator = createVerificationValidator;

/* =========================================================
   INFERRED TYPES
   ========================================================= */

/* ---- Create / Resubmit ---- */
export type CreateVerificationInput = z.infer<
  typeof createVerificationValidator
>;
export type ResubmitVerificationInput = z.infer<
  typeof resubmitVerificationValidator
>;

/* ---- Review / Expire / Revoke ---- */
export type ReviewVerificationInput = z.infer<
  typeof reviewVerificationValidator
>;
export type ExpireVerificationInput = z.infer<
  typeof expireVerificationValidator
>;
export type RevokeVerificationInput = z.infer<
  typeof revokeVerificationValidator
>;

/* ---- Params ---- */
export type VerificationIdInput = z.infer<typeof verificationIdValidator>;

/* ---- Lists ---- */
export type ListVerificationsQuery = z.infer<
  typeof listVerificationsValidator
>;
export type ListMyVerificationsQuery = z.infer<
  typeof listMyVerificationsValidator
>;

/* ---- Documents ---- */
export type VerificationDocumentInput = z.infer<
  typeof verificationDocumentInputSchema
>;