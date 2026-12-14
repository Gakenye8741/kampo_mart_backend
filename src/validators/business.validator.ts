// src/validators/business.validator.ts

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

const email = z.string().trim().email("Invalid email format").max(255).toLowerCase();

const uuid = (label: string) =>
  z.string({ error: `${label} is required` }).uuid(`${label} must be a valid UUID`);

const uuidList = (label: string, max = 100) =>
  z.array(uuid(label)).max(max, `Too many items (max ${max})`);

const url = z
  .string({ error: "URL is required" })
  .trim()
  .url("Must be a valid URL")
  .regex(/^https?:\/\//i, "URL must start with http or https")
  .max(2048, "URL is too long");

const title = (label: string, max = 255) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(2, `${label} must be at least 2 characters long`)
    .max(max, `${label} cannot exceed ${max} characters`);

const longText = (max: number) =>
  z.string().trim().max(max, `Cannot exceed ${max} characters`).optional().nullable();

const priceKes = z
  .number({ error: "Price is required" })
  .int("Price must be a whole number")
  .min(0, "Price cannot be negative")
  .max(100_000_000, "Price is too high");

const stock = z
  .number({ error: "Stock is required" })
  .int("Stock must be a whole number")
  .min(0, "Stock cannot be negative")
  .max(1_000_000, "Stock is too high");

const reason = z
  .string({ error: "Reason is required" })
  .trim()
  .min(3, "Reason must be at least 3 characters long")
  .max(500, "Reason cannot exceed 500 characters");

const date = z.coerce.date({ error: "A valid date is required" });

/* =========================================================
   PARAMS & PAGINATION
   ========================================================= */

export const idParamValidator = z.object({ id: uuid("ID") });

export const slugParamValidator = z.object({ slug: z.string().trim().min(1).max(255) });

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const paginationValidator = z.object(pageFields);

/* =========================================================
   BUSINESS PROFILE
   ========================================================= */

const businessFields = {
  name: title("Business name"),
  description: longText(5000),
  productsSummary: longText(500),
  logoUrl: url.optional().nullable(),
  coverUrl: url.optional().nullable(),
  phone: kenyanPhone.optional().nullable(),
  whatsapp: kenyanPhone.optional().nullable(),
  email: email.optional().nullable(),
  website: url.max(255).optional().nullable(),
  address: longText(500),
};

export const createBusinessValidator = z
  .object({
    ...businessFields,
    categoryId: uuid("Category ID").optional().nullable(),
    scope: z.enum(["campus", "countrywide"]).default("campus"),
    primaryCampusId: uuid("Campus ID").optional().nullable(),
  })
  .strict()
  .transform(({ scope, primaryCampusId, ...rest }, ctx) => {
    if (scope === "countrywide") {
      if (!primaryCampusId) return { ...rest, scope, primaryCampusId: null };
      ctx.addIssue({ code: "custom", path: ["primaryCampusId"], message: "A countrywide business cannot have a campus" });
      return z.NEVER;
    }
    if (primaryCampusId) return { ...rest, scope, primaryCampusId };
    ctx.addIssue({ code: "custom", path: ["primaryCampusId"], message: "A campus business needs a campus" });
    return z.NEVER;
  });

export const updateBusinessValidator = z
  .object({ ...businessFields, name: businessFields.name.optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export const updateBusinessContactsValidator = z
  .object({
    phone: businessFields.phone,
    whatsapp: businessFields.whatsapp,
    email: businessFields.email,
    website: businessFields.website,
  })
  .strict();

export const changeBusinessCategoryValidator = z
  .object({ categoryId: uuid("Category ID").nullable() })
  .strict();

export const moveBusinessToCampusValidator = z.object({ campusId: uuid("Campus ID") }).strict();

export const transferBusinessValidator = z.object({ newOwnerId: uuid("New owner ID") }).strict();

export const searchBusinessesValidator = z.object({
  ...pageFields,
  q: z.string().trim().max(100).optional(),
  categoryId: uuid("Category ID").optional(),
  campusId: uuid("Campus ID").optional(),
  scope: z.enum(["campus", "countrywide"]).optional(),
  verifiedOnly: z.stringbool().optional(),
  sort: z.enum(["newest", "popular", "rating", "name"]).optional(),
});

/* =========================================================
   ADMIN MODERATION
   ========================================================= */

export const moderationReasonValidator = z.object({ reason }).strict();

export const bulkApproveValidator = z
  .object({ ids: uuidList("Business ID", 50).min(1, "Select at least one business") })
  .strict();

export const adminListBusinessesValidator = z.object({
  ...pageFields,
  status: z.enum(["pending", "active", "suspended", "removed"]).optional(),
});

/* =========================================================
   CATEGORIES
   ========================================================= */

export const suggestCategoryValidator = z
  .object({
    name: title("Category name", 120),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const categoryFields = {
  name: title("Category name", 120),
  parentId: uuid("Parent ID").optional().nullable(),
  iconUrl: url.optional().nullable(),
  sortOrder: z.number().int().min(0).optional(),
};

export const createCategoryValidator = z.object(categoryFields).strict();

export const updateCategoryValidator = z
  .object({ ...categoryFields, name: categoryFields.name.optional(), isActive: z.boolean().optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

/* =========================================================
   PRODUCTS
   ========================================================= */

const productFields = {
  title: title("Product title"),
  description: longText(5000),
  categoryId: uuid("Category ID").optional().nullable(),
  priceKes: priceKes.optional().nullable(),
  isNegotiable: z.boolean().optional(),
  stock: stock.optional(),
  coverImageUrl: url.optional().nullable(),
};

export const createProductValidator = z.object(productFields).strict();

export const bulkCreateProductsValidator = z
  .object({ products: z.array(createProductValidator).min(1).max(100) })
  .strict();

export const updateProductValidator = z
  .object({ ...productFields, title: productFields.title.optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

export const updateProductPriceValidator = z.object({ priceKes: priceKes.nullable() }).strict();

export const setProductStockValidator = z.object({ stock }).strict();

export const adjustProductStockValidator = z
  .object({ delta: z.number().int().refine((v) => v !== 0, "Delta cannot be zero") })
  .strict();

export const bulkUpdatePricesValidator = z
  .object({ prices: z.array(z.object({ id: uuid("Product ID"), priceKes }).strict()).min(1).max(100) })
  .strict();

export const bulkSetProductsActiveValidator = z
  .object({ ids: uuidList("Product ID").min(1), isActive: z.boolean() })
  .strict();

export const searchProductsValidator = z
  .object({
    ...pageFields,
    q: z.string().trim().max(100).optional(),
    businessId: uuid("Business ID").optional(),
    categoryId: uuid("Category ID").optional(),
    campusId: uuid("Campus ID").optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    inStock: z.stringbool().optional(),
    sort: z.enum(["newest", "popular", "price_asc", "price_desc"]).optional(),
  })
  .refine((v) => v.minPrice == null || v.maxPrice == null || v.minPrice <= v.maxPrice, {
    message: "Maximum price must not be below minimum price",
    path: ["maxPrice"],
  });

export const lowStockQueryValidator = z.object({
  threshold: z.coerce.number().int().min(0).default(5),
});

/* =========================================================
   PRODUCT IMAGES
   ========================================================= */

export const addProductImagesValidator = z.object({ urls: z.array(url).min(1).max(10) }).strict();

export const updateProductImageValidator = z.object({ url }).strict();

export const reorderImagesValidator = z
  .object({ orderedIds: uuidList("Image ID", 10).min(1) })
  .strict();

/* =========================================================
   CAMPAIGNS
   ========================================================= */

const placement = z.enum(["home_banner", "category_top", "product_spotlight", "search_boost"]);
const targetScope = z.enum(["campus_specific", "nationwide"]);
const MAX_CAMPAIGN_MS = 180 * 24 * 60 * 60 * 1000;

const validRange = (v: { startsAt: Date; endsAt: Date }, ctx: z.RefinementCtx) => {
  const length = v.endsAt.getTime() - v.startsAt.getTime();
  if (length <= 0 || length > MAX_CAMPAIGN_MS)
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Campaign must run for up to 180 days" });
  if (v.endsAt.getTime() <= Date.now())
    ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End date must be in the future" });
};

export const createCampaignValidator = z
  .object({
    name: title("Campaign name"),
    description: longText(2000),
    targetScope,
    placement: placement.default("product_spotlight"),
    startsAt: date,
    endsAt: date,
    campusIds: uuidList("Campus ID").optional(),
    productIds: uuidList("Product ID", 50).optional(),
  })
  .strict()
  .superRefine(validRange)
  .refine((v) => v.targetScope !== "nationwide" || !v.campusIds?.length, {
    message: "Nationwide campaigns don't take a campus list",
    path: ["campusIds"],
  });

export const updateCampaignValidator = z
  .object({ name: title("Campaign name").optional(), description: longText(2000) })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: "Nothing to update" });

/** Also used to duplicate a campaign. */
export const rescheduleCampaignValidator = z
  .object({ startsAt: date, endsAt: date })
  .strict()
  .superRefine(validRange);

export const changePlacementValidator = z.object({ placement }).strict();

export const changeScopeValidator = z
  .object({ targetScope, campusIds: uuidList("Campus ID").default([]) })
  .strict();

export const setCampusesValidator = z.object({ campusIds: uuidList("Campus ID") }).strict();

export const setCampaignProductsValidator = z
  .object({ productIds: uuidList("Product ID", 50) })
  .strict();

export const quoteCampaignValidator = z
  .object({
    placement,
    targetScope,
    campusCount: z.number().int().min(1).optional(),
    startsAt: date,
    endsAt: date,
  })
  .strict()
  .superRefine(validRange);

export const listCampaignsValidator = z.object({
  ...pageFields,
  status: z.enum(["draft", "pending_payment", "active", "paused", "expired", "cancelled"]).optional(),
});

/* =========================================================
   AD SERVING & TRACKING
   ========================================================= */

export const placementsQueryValidator = z.object({
  placement,
  campusId: uuid("Campus ID").optional(),
  categoryId: uuid("Category ID").optional(),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

export const recordImpressionsValidator = z
  .object({ campaignIds: uuidList("Campaign ID", 20).min(1) })
  .strict();

/* =========================================================
   PAYMENTS
   ========================================================= */

export const initiatePaymentValidator = z
  .object({
    method: z.enum(["mpesa", "card", "bank", "cash", "manual"]).default("mpesa"),
    phone: kenyanPhone.optional(),
  })
  .strict()
  .refine((v) => v.method !== "mpesa" || v.phone, {
    message: "M-Pesa needs a phone number",
    path: ["phone"],
  });

/** Your own normalised shape: map the provider callback to this after verifying it. */
export const confirmPaymentValidator = z.object({
  providerRef: z.string().trim().min(1).max(120),
  paidAmountKes: z.number().int().positive(),
});

export const refundPaymentValidator = z.object({ reason }).strict();

/* =========================================================
   ANALYTICS
   ========================================================= */

export const dateRangeValidator = z
  .object({ from: date, to: date })
  .refine((v) => v.from < v.to, { message: "'to' must be after 'from'", path: ["to"] });

export const endingSoonValidator = z.object({
  days: z.coerce.number().int().min(1).max(30).default(3),
});

export const attachProviderRefValidator = z.object({
  providerRef: z.string().min(1).max(120),
});

export const adminPaymentStatusValidator = z
  .object({ status: z.enum(["succeeded", "failed", "held"]), reason })
  .strict();
/* =========================================================
   TYPE EXPORTS
   ========================================================= */

export type TIdParam = z.infer<typeof idParamValidator>;
export type TSlugParam = z.infer<typeof slugParamValidator>;
export type TPagination = z.infer<typeof paginationValidator>;
export type TCreateBusiness = z.infer<typeof createBusinessValidator>;
export type TUpdateBusiness = z.infer<typeof updateBusinessValidator>;
export type TUpdateBusinessContacts = z.infer<typeof updateBusinessContactsValidator>;
export type TChangeBusinessCategory = z.infer<typeof changeBusinessCategoryValidator>;
export type TMoveBusinessToCampus = z.infer<typeof moveBusinessToCampusValidator>;
export type TTransferBusiness = z.infer<typeof transferBusinessValidator>;
export type TSearchBusinesses = z.infer<typeof searchBusinessesValidator>;
export type TModerationReason = z.infer<typeof moderationReasonValidator>;
export type TBulkApprove = z.infer<typeof bulkApproveValidator>;
export type TAdminListBusinesses = z.infer<typeof adminListBusinessesValidator>;
export type TSuggestCategory = z.infer<typeof suggestCategoryValidator>;
export type TCreateCategory = z.infer<typeof createCategoryValidator>;
export type TUpdateCategory = z.infer<typeof updateCategoryValidator>;
export type TCreateProduct = z.infer<typeof createProductValidator>;
export type TBulkCreateProducts = z.infer<typeof bulkCreateProductsValidator>;
export type TUpdateProduct = z.infer<typeof updateProductValidator>;
export type TUpdateProductPrice = z.infer<typeof updateProductPriceValidator>;
export type TSetProductStock = z.infer<typeof setProductStockValidator>;
export type TAdjustProductStock = z.infer<typeof adjustProductStockValidator>;
export type TBulkUpdatePrices = z.infer<typeof bulkUpdatePricesValidator>;
export type TBulkSetProductsActive = z.infer<typeof bulkSetProductsActiveValidator>;
export type TSearchProducts = z.infer<typeof searchProductsValidator>;
export type TLowStockQuery = z.infer<typeof lowStockQueryValidator>;
export type TAddProductImages = z.infer<typeof addProductImagesValidator>;
export type TUpdateProductImage = z.infer<typeof updateProductImageValidator>;
export type TReorderImages = z.infer<typeof reorderImagesValidator>;
export type TCreateCampaign = z.infer<typeof createCampaignValidator>;
export type TUpdateCampaign = z.infer<typeof updateCampaignValidator>;
export type TRescheduleCampaign = z.infer<typeof rescheduleCampaignValidator>;
export type TChangePlacement = z.infer<typeof changePlacementValidator>;
export type TChangeScope = z.infer<typeof changeScopeValidator>;
export type TSetCampuses = z.infer<typeof setCampusesValidator>;
export type TSetCampaignProducts = z.infer<typeof setCampaignProductsValidator>;
export type TQuoteCampaign = z.infer<typeof quoteCampaignValidator>;
export type TListCampaigns = z.infer<typeof listCampaignsValidator>;
export type TPlacementsQuery = z.infer<typeof placementsQueryValidator>;
export type TRecordImpressions = z.infer<typeof recordImpressionsValidator>;
export type TInitiatePayment = z.infer<typeof initiatePaymentValidator>;
export type TConfirmPayment = z.infer<typeof confirmPaymentValidator>;
export type TRefundPayment = z.infer<typeof refundPaymentValidator>;
export type TDateRange = z.infer<typeof dateRangeValidator>;
export type TEndingSoon = z.infer<typeof endingSoonValidator>;