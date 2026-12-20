// src/modules/global-search/global-search.validator.ts
import { z } from "zod";

const searchTypeSchema = z.enum([
  "service", "provider", "listing", "hostel", "project",
  "opportunity", "event", "brand_deal", "business", "user",
  "product",
]);

export const globalSearchQueryValidator = z.object({
  search: z.string().trim().min(2, "Search must be at least 2 characters").max(100),
  campusId: z.string().uuid().optional(),
  types: z.preprocess(
    (v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()) : v),
    z.array(searchTypeSchema).optional()
  ),
  categoryId: z.string().uuid().optional(),
  minPriceKes: z.coerce.number().int().min(0).optional(),
  maxPriceKes: z.coerce.number().int().min(0).optional(),
  verifiedOnly: z.coerce.boolean().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict();