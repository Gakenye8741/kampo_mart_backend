// src/services/business.service.ts
import db, { dbDirect } from "../../drizzle/db";
import { and, asc, desc, eq, exists, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, or, sql, type SQL } from "drizzle-orm";
import {
  TInsertBusiness,
  TInsertBusinessProduct,
  TInsertCategory,
  TSelectBusiness,
  TSelectBusinessCampaign,
  TSelectBusinessProduct,
  TSelectPayment,
  users,
  businesses,
  businessProducts,
  businessProductImages,
  businessCampaigns,
  businessCampaignCampuses,
  businessCampaignProducts,
  payments,
  notifications,
  adminAuditLogs,
} from "../../drizzle/schema";

/* =========================================================
   INTEGRATED SERVICES — campus + categories
   ========================================================= */
import {
  getActiveCampusByIdService,
  getCampusByIdService,
} from "../campus/campus.service";

import {
  getActiveCategoryByIdService,
  getActiveCategoryBySlugService,
  createCategoryService,
  updateCategoryService,
  suggestCategoryService,
  approveCategorySuggestionService as approveSuggestionDownstream,
  rejectCategorySuggestionService as rejectSuggestionDownstream,
  listPendingSuggestionsService,
  listUserSuggestionsService,
  getActiveCategoriesService,
  generateCategorySlugService,
} from "../categories/categories.service";

/* =========================================================
   CONSTANTS, TYPES & TYPED ERRORS
   ========================================================= */

export type Tx = Parameters<Parameters<typeof dbDirect.transaction>[0]>[0];
export type Executor = typeof db | Tx;

export type BusinessErrorCode = "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "INVALID";

const HTTP_STATUS: Record<BusinessErrorCode, number> = { NOT_FOUND: 404, FORBIDDEN: 403, CONFLICT: 409, INVALID: 400 };

export class BusinessError extends Error {
  constructor(
    message: string,
    public readonly code: BusinessErrorCode,
    public readonly httpStatus: number = HTTP_STATUS[code]
  ) {
    super(message);
    this.name = "BusinessError";
  }
}

const fail = (code: BusinessErrorCode, message: string): never => {
  throw new BusinessError(message, code);
};

function isUniqueViolation(err: unknown): boolean {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "23505" || e?.cause?.code === "23505";
}

const onDuplicate = (message: string) => (err: unknown): never => {
  if (isUniqueViolation(err)) return fail("CONFLICT", message);
  throw err;
};

const must = <T>(row: T | undefined | null, what: string): T => row ?? fail("NOT_FOUND", `${what} not found`);

export type PageInput = { page?: number; limit?: number };
const paging = ({ page = 1, limit = 20 }: PageInput = {}) => {
  const l = Math.min(Math.max(Math.trunc(limit) || 20, 1), 100);
  return { limit: l, offset: (Math.max(Math.trunc(page) || 1, 1) - 1) * l };
};

const pick = <T extends object, K extends keyof T>(obj: T, keys: readonly K[]) =>
  Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]])) as Partial<Pick<T, K>>;

const slugify = (v: string) =>
  v.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 200) || "item";
const randomSuffix = () => Math.random().toString(36).slice(2, 7);
const likeTerm = (q: string) => `%${q.trim().replace(/[\\%_]/g, "\\$&")}%`;

const assertNonNegativeInt = (n: number | null | undefined, field: string) => {
  if (n != null && (!Number.isInteger(n) || n < 0)) fail("INVALID", `${field} must be a whole number >= 0`);
};
const assertText = (v: string | undefined, field: string) => {
  if (v !== undefined && !v.trim()) fail("INVALID", `${field} is required`);
};

/* =========================================================
   DOWNSTREAM ERROR TRANSLATION
   ========================================================= */
async function callDownstream<T>(
  fn: () => Promise<T>,
  opts: { notFoundMessage?: string; conflictMessage?: string; invalidMessage?: string } = {}
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof BusinessError) throw err;
    if (err instanceof Error) {
      const msg = err.message;
      if (opts.notFoundMessage && /not found/i.test(msg)) fail("NOT_FOUND", opts.notFoundMessage);
      if (opts.conflictMessage && /already exists|already using|already in use|similar category/i.test(msg)) fail("CONFLICT", opts.conflictMessage);
      if (opts.invalidMessage) fail("INVALID", opts.invalidMessage);
      throw err;
    }
    throw err;
  }
}

async function assertActiveCampus(campusId: string) {
  const campus = await getActiveCampusByIdService(campusId);
  if (!campus) fail("INVALID", "Campus not found or inactive");
  return campus;
}
async function assertCampusExists(campusId: string) {
  const campus = await getCampusByIdService(campusId);
  if (!campus) fail("NOT_FOUND", "Campus not found");
  return campus;
}
async function assertBusinessCategory(categoryId: string | null | undefined) {
  if (!categoryId) return;
  const category = await getActiveCategoryByIdService(categoryId);
  if (!category || category.type !== "business" || category.suggestionStatus !== "approved") {
    fail("INVALID", "Choose an active business category");
  }
  return category;
}

/* =========================================================
   AUTH / OWNERSHIP
   ========================================================= */
async function requireAdmin(userId: string, ex: Executor = db) {
  const [u] = await ex.select().from(users)
    .where(and(eq(users.id, userId), eq(users.role, "admin"), eq(users.isActive, true), isNull(users.deletedAt)));
  return u ?? fail("FORBIDDEN", "Admin access required");
}

async function requireOwnedBusiness(actorId: string, businessId: string, ex: Executor = db) {
  const [b] = await ex.select().from(businesses)
    .where(and(eq(businesses.id, businessId), isNull(businesses.deletedAt)));
  const business = must(b, "Business");
  if (business.ownerId !== actorId) fail("FORBIDDEN", "You do not own this business");
  return business;
}

const audit = (ex: Executor, adminId: string, action: string, targetType: string, targetId: string, metadata?: Record<string, unknown>) =>
  ex.insert(adminAuditLogs).values({ adminId, action, targetType, targetId, metadata });

const notify = (ex: Executor, userId: string, title: string, body: string, type: "system" | "payment" | "verification" = "system", data?: Record<string, unknown>) =>
  ex.insert(notifications).values({ userId, type, title, body, data });

const total = sql<number>`count(*)`.mapWith(Number);

/* =========================================================
   BUSINESS — PROFILE (owner)
   ========================================================= */

const BUSINESS_FIELDS = ["name", "description", "productsSummary", "logoUrl", "coverUrl", "phone", "whatsapp", "email", "website", "address"] as const;
export type BusinessProfileInput = Pick<TInsertBusiness, (typeof BUSINESS_FIELDS)[number]>;
export type CreateBusinessInput = BusinessProfileInput &
  { categoryId?: string | null } &
  ({ scope?: "campus"; primaryCampusId: string } | { scope: "countrywide"; primaryCampusId?: null });

export async function isSlugAvailableService(slug: string) {
  const [row] = await db.select({ id: businesses.id }).from(businesses).where(eq(businesses.slug, slug));
  return !row;
}
export async function generateBusinessSlugService(name: string) {
  let slug = slugify(name);
  while (!(await isSlugAvailableService(slug))) slug = `${slugify(name)}-${randomSuffix()}`;
  return slug;
}

export async function createBusinessService(ownerId: string, input: CreateBusinessInput) {
  assertText(input.name ?? "", "name");
  const scope = input.scope ?? "campus";
  if (scope === "campus" && !input.primaryCampusId) fail("INVALID", "A campus business needs a primary campus");
  if (scope === "campus" && input.primaryCampusId) await assertActiveCampus(input.primaryCampusId);
  await assertBusinessCategory(input.categoryId);

  const [row] = await db.insert(businesses).values({
    ...pick(input, BUSINESS_FIELDS), name: input.name.trim(), ownerId, scope,
    primaryCampusId: scope === "campus" ? input.primaryCampusId : null,
    categoryId: input.categoryId ?? null, slug: await generateBusinessSlugService(input.name),
  }).returning().catch(onDuplicate("A business with this name was just created, please retry"));
  return row!;
}

export async function getBusinessByIdService(id: string) {
  return must(await db.query.businesses.findFirst({ where: and(eq(businesses.id, id), isNull(businesses.deletedAt)) }), "Business");
}

export async function getMyBusinessService(ownerId: string, id: string) {
  await requireOwnedBusiness(ownerId, id);
  return must(await db.query.businesses.findFirst({
    where: eq(businesses.id, id),
    with: {
      category: true,
      primaryCampus: true,
      products: true,
      campaigns: true,
    },
  }), "Business");
}

export const listMyBusinessesService = (ownerId: string) =>
  db.select().from(businesses).where(and(eq(businesses.ownerId, ownerId), isNull(businesses.deletedAt))).orderBy(desc(businesses.createdAt));

export const listMyDeletedBusinessesService = (ownerId: string) =>
  db.select().from(businesses).where(and(eq(businesses.ownerId, ownerId), isNotNull(businesses.deletedAt)));

export async function updateBusinessService(ownerId: string, id: string, input: Partial<BusinessProfileInput>) {
  await requireOwnedBusiness(ownerId, id);
  assertText(input.name, "name");
  const patch = pick(input, BUSINESS_FIELDS);
  if (!Object.keys(patch).length) fail("INVALID", "Nothing to update");
  const [row] = await db.update(businesses).set(patch).where(eq(businesses.id, id)).returning();
  return row!;
}

export const updateBusinessLogoService = (ownerId: string, id: string, logoUrl: string | null) => updateBusinessService(ownerId, id, { logoUrl });
export const updateBusinessCoverService = (ownerId: string, id: string, coverUrl: string | null) => updateBusinessService(ownerId, id, { coverUrl });
export const updateBusinessContactsService = (ownerId: string, id: string, c: Pick<BusinessProfileInput, "phone" | "whatsapp" | "email" | "website">) =>
  updateBusinessService(ownerId, id, pick(c, ["phone", "whatsapp", "email", "website"]));
export const updateBusinessAddressService = (ownerId: string, id: string, address: string | null) => updateBusinessService(ownerId, id, { address });
export const updateProductsSummaryService = (ownerId: string, id: string, productsSummary: string | null) => updateBusinessService(ownerId, id, { productsSummary });

export async function changeBusinessCategoryService(ownerId: string, id: string, categoryId: string | null) {
  await requireOwnedBusiness(ownerId, id);
  await assertBusinessCategory(categoryId);
  const [row] = await db.update(businesses).set({ categoryId }).where(eq(businesses.id, id)).returning();
  return row!;
}

export async function makeBusinessCountrywideService(ownerId: string, id: string) {
  await requireOwnedBusiness(ownerId, id);
  const [row] = await db.update(businesses).set({ scope: "countrywide", primaryCampusId: null }).where(eq(businesses.id, id)).returning();
  return row!;
}

export async function moveBusinessToCampusService(ownerId: string, id: string, campusId: string) {
  await requireOwnedBusiness(ownerId, id);
  await assertActiveCampus(campusId);
  const [row] = await db.update(businesses).set({ scope: "campus", primaryCampusId: campusId }).where(eq(businesses.id, id)).returning();
  return row!;
}

export async function deleteBusinessService(ownerId: string, id: string) {
  return dbDirect.transaction(async (tx) => {
    await requireOwnedBusiness(ownerId, id, tx);
    await tx.update(businessCampaigns).set({ status: "cancelled" })
      .where(and(eq(businessCampaigns.businessId, id), ne(businessCampaigns.status, "expired")));
    const [row] = await tx.update(businesses).set({ deletedAt: new Date() }).where(eq(businesses.id, id)).returning();
    return row!;
  });
}

export async function restoreBusinessService(ownerId: string, id: string) {
  const [row] = await db.update(businesses).set({ deletedAt: null, status: "pending", isVerified: false })
    .where(and(
      eq(businesses.id, id), eq(businesses.ownerId, ownerId),
      isNotNull(businesses.deletedAt),
      ne(businesses.status, "suspended"), ne(businesses.status, "removed"),
    )).returning();
  return must(row, "Restorable business");
}

export async function resubmitBusinessService(ownerId: string, id: string) {
  const business = await requireOwnedBusiness(ownerId, id);
  const [last] = await db.select().from(adminAuditLogs)
    .where(and(eq(adminAuditLogs.targetType, "business"), eq(adminAuditLogs.targetId, id)))
    .orderBy(desc(adminAuditLogs.createdAt)).limit(1);
  if (business.status !== "removed" || last?.action !== "business.reject") fail("CONFLICT", "This business cannot be resubmitted");
  const [row] = await db.update(businesses).set({ status: "pending" }).where(eq(businesses.id, id)).returning();
  return row!;
}

export async function getProfileCompletenessService(ownerId: string, id: string) {
  const business = await requireOwnedBusiness(ownerId, id);
  const fields = ["description", "productsSummary", "logoUrl", "coverUrl", "phone", "whatsapp", "email", "address", "categoryId"] as const;
  const missing = fields.filter((f) => !business[f]);
  return { percent: Math.round(((fields.length - missing.length) / fields.length) * 100), missing };
}

export async function transferBusinessOwnershipService(adminId: string, id: string, newOwnerId: string) {
  return dbDirect.transaction(async (tx) => {
    await requireAdmin(adminId, tx);
    const [u] = await tx.select().from(users).where(and(eq(users.id, newOwnerId), eq(users.isActive, true)));
    must(u, "New owner");
    const [row] = await tx.update(businesses).set({ ownerId: newOwnerId }).where(eq(businesses.id, id)).returning();
    must(row, "Business");
    await audit(tx, adminId, "business.transfer", "business", id, { newOwnerId });
    await notify(tx, newOwnerId, "Business transferred to you", `You now own ${row!.name}.`);
    return row!;
  });
}

export const touchlessViewIncrement = { viewCount: sql`${businesses.viewCount} + 1`, updatedAt: sql`${businesses.updatedAt}` };

/* =========================================================
   BUSINESS — DISCOVERY (public)
   ========================================================= */

const liveBusiness = () => and(eq(businesses.status, "active"), isNull(businesses.deletedAt))!;

export type BusinessFilters = PageInput & {
  q?: string; categoryId?: string; campusId?: string; scope?: "campus" | "countrywide";
  verifiedOnly?: boolean; sort?: "newest" | "popular" | "rating" | "name";
};

export async function searchBusinessesService(f: BusinessFilters = {}) {
  const where: (SQL | undefined)[] = [liveBusiness()];
  if (f.q?.trim()) where.push(or(ilike(businesses.name, likeTerm(f.q)), ilike(businesses.description, likeTerm(f.q)), ilike(businesses.productsSummary, likeTerm(f.q))));
  if (f.categoryId) where.push(eq(businesses.categoryId, f.categoryId));
  if (f.campusId) where.push(or(eq(businesses.primaryCampusId, f.campusId), eq(businesses.scope, "countrywide")));
  if (f.scope) where.push(eq(businesses.scope, f.scope));
  if (f.verifiedOnly) where.push(eq(businesses.isVerified, true));
  const order = { newest: desc(businesses.createdAt), popular: desc(businesses.viewCount), rating: desc(businesses.ratingAvg), name: asc(businesses.name) }[f.sort ?? "newest"];
  const condition = and(...where);

  const [items, [count]] = await Promise.all([
    db.select().from(businesses).where(condition).orderBy(order, asc(businesses.id)).limit(paging(f).limit).offset(paging(f).offset),
    db.select({ total }).from(businesses).where(condition),
  ]);
  return { items, total: count!.total };
}

export const listActiveBusinessesService = (p: PageInput = {}) => searchBusinessesService(p);
export const listBusinessesByCampusService = (campusId: string, p: PageInput = {}) => searchBusinessesService({ ...p, campusId });
export const listCountrywideBusinessesService = (p: PageInput = {}) => searchBusinessesService({ ...p, scope: "countrywide" });
export const listBusinessesByCategoryService = (categoryId: string, p: PageInput = {}) => searchBusinessesService({ ...p, categoryId });
export const listVerifiedBusinessesService = (p: PageInput = {}) => searchBusinessesService({ ...p, verifiedOnly: true });
export const listNewestBusinessesService = (p: PageInput = {}) => searchBusinessesService({ ...p, sort: "newest" });
export const listPopularBusinessesService = (p: PageInput = {}) => searchBusinessesService({ ...p, sort: "popular" });
export const listTopRatedBusinessesService = (p: PageInput = {}) => searchBusinessesService({ ...p, sort: "rating" });

export async function getPublicBusinessBySlugService(slug: string) {
  const row = await db.query.businesses.findFirst({
    where: and(eq(businesses.slug, slug), liveBusiness()),
    with: {
      category: true,
      primaryCampus: true,
      owner: { columns: { id: true, fullName: true, avatarUrl: true, trustTier: true } },
      products: { with: { images: true } },
    },
  });
  const business = must(row, "Business");
  // Filter active, non-deleted products in JS (nested `where` not supported in `with`)
  return { ...business, products: business.products.filter((p) => p.isActive && !p.deletedAt) };
}

export async function listSimilarBusinessesService(businessId: string, limit = 6) {
  const [me] = await db.select().from(businesses).where(eq(businesses.id, businessId));
  const business = must(me, "Business");
  if (!business.categoryId) return [];
  return db.select().from(businesses)
    .where(and(liveBusiness(), eq(businesses.categoryId, business.categoryId), ne(businesses.id, businessId)))
    .orderBy(desc(businesses.viewCount)).limit(paging({ limit }).limit);
}

export async function getBusinessContactsService(businessId: string) {
  const row = await db.query.businesses.findFirst({
    where: and(eq(businesses.id, businessId), liveBusiness()),
    columns: { phone: true, whatsapp: true, email: true, website: true, address: true },
  });
  return must(row, "Business");
}

export async function getWhatsAppLinkService(businessId: string, message = "Hi, I found you on campus marketplace.") {
  const { whatsapp } = await getBusinessContactsService(businessId);
  if (!whatsapp) return null;
  const digits = whatsapp.replace(/\D/g, "").replace(/^0/, "254");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export async function recordBusinessViewService(businessId: string) {
  await db.update(businesses).set(touchlessViewIncrement).where(and(eq(businesses.id, businessId), liveBusiness()));
}

export const countBusinessesByCategoryService = () =>
  db.select({ categoryId: businesses.categoryId, total }).from(businesses).where(liveBusiness()).groupBy(businesses.categoryId);
export const countBusinessesByCampusService = () =>
  db.select({ campusId: businesses.primaryCampusId, total }).from(businesses).where(liveBusiness()).groupBy(businesses.primaryCampusId);

/* =========================================================
   BUSINESS — ADMIN
   ========================================================= */

type BusinessStatus = TSelectBusiness["status"];

async function transition(tx: Tx, adminId: string, id: string, from: BusinessStatus[], to: BusinessStatus, action: string, title: string, reason?: string) {
  const [row] = await tx.update(businesses).set({ status: to }).where(and(eq(businesses.id, id), inArray(businesses.status, from), isNull(businesses.deletedAt))).returning();
  if (!row) fail("CONFLICT", `Business is missing or cannot be moved to ${to}`);
  await audit(tx, adminId, `business.${action}`, "business", id, { reason });
  await notify(tx, row!.ownerId, title, `${row!.name}${reason ? `: ${reason}` : ""}`, "system", { businessId: id });
  return row!;
}
const moderate = (adminId: string, id: string, from: BusinessStatus[], to: BusinessStatus, action: string, title: string, reason?: string) =>
  dbDirect.transaction(async (tx) => {
    await requireAdmin(adminId, tx);
    return transition(tx, adminId, id, from, to, action, title, reason);
  });

export const approveBusinessService = (adminId: string, id: string) => moderate(adminId, id, ["pending"], "active", "approve", "Business approved");
export const rejectBusinessService = (adminId: string, id: string, reason: string) => moderate(adminId, id, ["pending"], "removed", "reject", "Business rejected", reason);
export const suspendBusinessService = (adminId: string, id: string, reason: string) => moderate(adminId, id, ["active"], "suspended", "suspend", "Business suspended", reason);
export const reactivateBusinessService = (adminId: string, id: string) => moderate(adminId, id, ["suspended"], "active", "reactivate", "Business reactivated");
export const removeBusinessService = (adminId: string, id: string, reason: string) => moderate(adminId, id, ["pending", "active", "suspended"], "removed", "remove", "Business removed", reason);

export const bulkApproveBusinessesService = (adminId: string, ids: string[]) =>
  dbDirect.transaction(async (tx) => {
    await requireAdmin(adminId, tx);
    const out: TSelectBusiness[] = [];
    for (const id of new Set(ids)) out.push(await transition(tx, adminId, id, ["pending"], "active", "approve", "Business approved"));
    return out;
  });

/**
 * Direct admin toggling is intentionally disabled.
 * Business verification must be reviewed through the document-backed
 * verifications workflow (reviewVerificationService), which updates the
 * exact business associated with the verification request.
 *
 * These exports remain in place so existing imports do not break, but they
 * no longer bypass document review by changing businesses.isVerified.
 */
async function setVerified(
  _adminId: string,
  _id: string,
  _isVerified: boolean
): Promise<never> {
  throw new BusinessError(
    "Business verification must be approved or revoked through the document verification workflow",
    "CONFLICT"
  );
}
export const verifyBusinessService = (adminId: string, id: string) => setVerified(adminId, id, true);
export const unverifyBusinessService = (adminId: string, id: string) => setVerified(adminId, id, false);

export async function adminListBusinessesService(adminId: string, status?: BusinessStatus, p: PageInput = {}) {
  await requireAdmin(adminId);
  return db.select().from(businesses).where(status ? eq(businesses.status, status) : undefined)
    .orderBy(desc(businesses.createdAt)).limit(paging(p).limit).offset(paging(p).offset);
}
export async function listPendingBusinessesService(adminId: string, p: PageInput = {}) {
  await requireAdmin(adminId);
  return db.query.businesses.findMany({
    where: and(eq(businesses.status, "pending"), isNull(businesses.deletedAt)),
    orderBy: asc(businesses.createdAt),
    with: { owner: { columns: { id: true, fullName: true, phone: true } }, category: true },
    limit: paging(p).limit,
    offset: paging(p).offset,
  });
}
export async function listDeletedBusinessesService(adminId: string, p: PageInput = {}) {
  await requireAdmin(adminId);
  return db.select().from(businesses).where(isNotNull(businesses.deletedAt)).limit(paging(p).limit).offset(paging(p).offset);
}
export async function getBusinessStatusCountsService(adminId: string) {
  await requireAdmin(adminId);
  return db.select({ status: businesses.status, total }).from(businesses).where(isNull(businesses.deletedAt)).groupBy(businesses.status);
}
export async function getBusinessAuditTrailService(adminId: string, id: string) {
  await requireAdmin(adminId);
  return db.select().from(adminAuditLogs)
    .where(and(eq(adminAuditLogs.targetType, "business"), eq(adminAuditLogs.targetId, id)))
    .orderBy(desc(adminAuditLogs.createdAt));
}

/* =========================================================
   BUSINESS CATEGORIES  (delegated to categories.service)
   ========================================================= */

export async function listBusinessCategoriesService() {
  const result = await getActiveCategoriesService({ type: "business", limit: 100 });
  return result.data.filter((c) => c.suggestionStatus === "approved");
}
export async function getBusinessCategoryBySlugService(slug: string) {
  const category = await getActiveCategoryBySlugService(slug);
  if (!category || category.type !== "business" || category.suggestionStatus !== "approved") {
    fail("NOT_FOUND", "Category not found");
  }
  return category;
}
export async function getBusinessCategoryTreeService() {
  const rows = await listBusinessCategoriesService();
  return rows.filter((r) => !r.parentId).map((r) => ({ ...r, children: rows.filter((x) => x.parentId === r.id) }));
}
export async function suggestBusinessCategoryService(userId: string, name: string, note?: string) {
  assertText(name, "name");
  return callDownstream(
    () =>
      suggestCategoryService({
        name: name.trim(),
        type: "business",
        parentId: null,
        iconUrl: null,
        note: note?.trim() || "Suggested via business dashboard.",
        suggestedBy: userId,
      }),
    { conflictMessage: "A similar category already exists", invalidMessage: "Could not submit category suggestion" }
  );
}
export async function listMyCategorySuggestionsService(userId: string) {
  const result = await listUserSuggestionsService(userId, 1, 100);
  return result.data.filter((c) => c.type === "business");
}
export async function listPendingCategorySuggestionsService(adminId: string) {
  await requireAdmin(adminId);
  const result = await listPendingSuggestionsService(1, 100);
  return result.data.filter((c) => c.type === "business");
}
export async function approveCategorySuggestionService(adminId: string, id: string) {
  await requireAdmin(adminId);
  return callDownstream(
    () => approveSuggestionDownstream(id, {}),
    { notFoundMessage: "No pending suggestion with that id", conflictMessage: "This suggestion cannot be approved" }
  );
}
export async function rejectCategorySuggestionService(adminId: string, id: string, reason: string) {
  await requireAdmin(adminId);
  return callDownstream(
    () => rejectSuggestionDownstream(id, reason),
    { notFoundMessage: "No pending suggestion with that id", conflictMessage: "This suggestion cannot be rejected" }
  );
}

type CategoryInput = Pick<TInsertCategory, "name" | "parentId" | "iconUrl" | "sortOrder">;

export async function createBusinessCategoryService(adminId: string, input: CategoryInput) {
  await requireAdmin(adminId);
  assertText(input.name, "name");
  const slug = await generateCategorySlugService(input.name);
  return callDownstream(
    () =>
      createCategoryService({
        ...input,
        name: input.name.trim(),
        slug,
        type: "business",
        isActive: true,
      }),
    { conflictMessage: "A category with this slug already exists", invalidMessage: "Could not create category" }
  );
}
export async function updateBusinessCategoryService(adminId: string, id: string, input: Partial<CategoryInput & { isActive: boolean }>) {
  await requireAdmin(adminId);
  if (input.parentId === id) fail("INVALID", "A category cannot be its own parent");
  const row = await callDownstream(
    () => updateCategoryService(id, pick(input, ["name", "parentId", "iconUrl", "sortOrder", "isActive"])),
    { notFoundMessage: "Category not found", conflictMessage: "Category update conflicts with an existing record" }
  );
  if (row.type !== "business") fail("NOT_FOUND", "Category not found");
  return row;
}
export const setBusinessCategoryActiveService = (adminId: string, id: string, isActive: boolean) =>
  updateBusinessCategoryService(adminId, id, { isActive });

/* =========================================================
   PRODUCTS
   ========================================================= */

const PRODUCT_FIELDS = ["title", "description", "categoryId", "priceKes", "isNegotiable", "stock", "coverImageUrl"] as const;
export type ProductInput = Pick<TInsertBusinessProduct, (typeof PRODUCT_FIELDS)[number]>;
const liveProduct = () => and(eq(businessProducts.isActive, true), isNull(businessProducts.deletedAt), eq(businesses.status, "active"), isNull(businesses.deletedAt))!;

export async function requireOwnedProductService(actorId: string, productId: string, ex: Executor = db) {
  const [row] = await ex.select().from(businessProducts).where(and(eq(businessProducts.id, productId), isNull(businessProducts.deletedAt)));
  const product = must(row, "Product");
  await requireOwnedBusiness(actorId, product.businessId, ex);
  return product;
}

async function productSlug(businessId: string, title: string, ex: Executor) {
  const base = slugify(title);
  const [hit] = await ex.select({ id: businessProducts.id }).from(businessProducts)
    .where(and(eq(businessProducts.businessId, businessId), eq(businessProducts.slug, base)));
  return hit ? `${base}-${randomSuffix()}` : base;
}

async function insertProduct(ex: Executor, businessId: string, input: ProductInput) {
  assertText(input.title ?? "", "title");
  assertNonNegativeInt(input.priceKes, "priceKes");
  assertNonNegativeInt(input.stock, "stock");
  const [row] = await ex.insert(businessProducts).values({
    ...pick(input, PRODUCT_FIELDS),
    title: input.title.trim(),
    businessId,
    slug: await productSlug(businessId, input.title, ex),
  }).returning().catch(onDuplicate("A product with this title already exists, please retry"));
  return row!;
}

export async function createProductService(actorId: string, businessId: string, input: ProductInput) {
  await requireOwnedBusiness(actorId, businessId);
  return insertProduct(db, businessId, input);
}
export const bulkCreateProductsService = (actorId: string, businessId: string, inputs: ProductInput[]) =>
  dbDirect.transaction(async (tx) => {
    await requireOwnedBusiness(actorId, businessId, tx);
    if (!inputs.length || inputs.length > 100) fail("INVALID", "Send 1-100 products");
    const out: TSelectBusinessProduct[] = [];
    for (const input of inputs) out.push(await insertProduct(tx, businessId, input));
    return out;
  });

export const getMyProductService = (actorId: string, id: string) => requireOwnedProductService(actorId, id);

/** Uses relation `with` — no joins, no nested `where`. */
export async function getProductByIdService(id: string) {
  const row = await db.query.businessProducts.findFirst({
    where: and(eq(businessProducts.id, id), isNull(businessProducts.deletedAt)),
    with: { business: true, category: true, images: true },
  });
  const product = must(row, "Product");
  if (product.business.status !== "active" || product.business.deletedAt) fail("NOT_FOUND", "Product not found");
  return product;
}

/** Uses relation `with` — no joins. */
export async function getProductBySlugService(businessSlug: string, productSlugValue: string) {
  const business = await db.query.businesses.findFirst({
    where: and(eq(businesses.slug, businessSlug), liveBusiness()),
    columns: { id: true },
  });
  must(business, "Business");
  const product = await db.query.businessProducts.findFirst({
    where: and(eq(businessProducts.businessId, business!.id), eq(businessProducts.slug, productSlugValue), eq(businessProducts.isActive, true), isNull(businessProducts.deletedAt)),
    with: { business: true, category: true, images: true },
  });
  return must(product, "Product");
}

export async function listMyProductsService(actorId: string, businessId: string, page: PageInput = {}) {
  await requireOwnedBusiness(actorId, businessId);
  return db.select().from(businessProducts).where(and(eq(businessProducts.businessId, businessId), isNull(businessProducts.deletedAt)))
    .orderBy(desc(businessProducts.createdAt)).limit(paging(page).limit).offset(paging(page).offset);
}

export type ProductFilters = PageInput & {
  q?: string; businessId?: string; categoryId?: string; campusId?: string; minPrice?: number; maxPrice?: number;
  inStock?: boolean; sort?: "newest" | "popular" | "price_asc" | "price_desc";
};

/** Uses relation `with` — no nested `where`. */
export async function searchProductsService(f: ProductFilters = {}) {
  const conditions: SQL[] = [eq(businessProducts.isActive, true), isNull(businessProducts.deletedAt)];
  if (f.q?.trim()) {
    const q = or(ilike(businessProducts.title, likeTerm(f.q)), ilike(businessProducts.description, likeTerm(f.q)));
    if (q) conditions.push(q);
  }
  if (f.businessId) conditions.push(eq(businessProducts.businessId, f.businessId));
  if (f.categoryId) conditions.push(eq(businessProducts.categoryId, f.categoryId));
  if (f.minPrice != null) conditions.push(gte(businessProducts.priceKes, f.minPrice));
  if (f.maxPrice != null) conditions.push(lte(businessProducts.priceKes, f.maxPrice));
  if (f.inStock) conditions.push(sql`${businessProducts.stock} > 0`);

  const order = { newest: desc(businessProducts.createdAt), popular: desc(businessProducts.viewCount), price_asc: asc(businessProducts.priceKes), price_desc: desc(businessProducts.priceKes) }[f.sort ?? "newest"];

  const rows = await db.query.businessProducts.findMany({
    where: and(...conditions),
    orderBy: [order, asc(businessProducts.id)],
    limit: paging(f).limit,
    offset: paging(f).offset,
    with: { business: true, images: true, category: true },
  });

  // filter by business status + campus in JS (nested `where` isn't supported)
  return rows.filter((r) => {
    if (!r.business) return false;
    if (r.business.status !== "active" || r.business.deletedAt) return false;
    if (f.campusId && r.business.scope !== "countrywide" && r.business.primaryCampusId !== f.campusId) return false;
    return true;
  });
}

export const listProductsByBusinessService = (businessId: string, f: PageInput = {}) => searchProductsService({ ...f, businessId });
export const listProductsByCategoryService = (categoryId: string, f: PageInput = {}) => searchProductsService({ ...f, categoryId });
export const listProductsByCampusService = (campusId: string, f: PageInput = {}) => searchProductsService({ ...f, campusId });
export const listNewestProductsService = (f: PageInput = {}) => searchProductsService({ ...f, sort: "newest" });
export const listPopularProductsService = (f: PageInput = {}) => searchProductsService({ ...f, sort: "popular" });

/** Uses relation `with`. */
export async function listRelatedProductsService(productId: string, limit = 8) {
  const me = await db.query.businessProducts.findFirst({ where: eq(businessProducts.id, productId) });
  const product = must(me, "Product");
  const match = product.categoryId
    ? eq(businessProducts.categoryId, product.categoryId)
    : eq(businessProducts.businessId, product.businessId);
  const rows = await db.query.businessProducts.findMany({
    where: and(eq(businessProducts.isActive, true), isNull(businessProducts.deletedAt), match, ne(businessProducts.id, productId)),
    limit: paging({ limit }).limit,
    with: { business: true, images: true },
  });
  return rows.filter((r) => r.business && r.business.status === "active" && !r.business.deletedAt);
}

export async function updateProductService(actorId: string, id: string, input: Partial<ProductInput>) {
  await requireOwnedProductService(actorId, id);
  assertText(input.title, "title");
  assertNonNegativeInt(input.priceKes, "priceKes");
  assertNonNegativeInt(input.stock, "stock");
  const patch = pick(input, PRODUCT_FIELDS);
  if (!Object.keys(patch).length) fail("INVALID", "Nothing to update");
  const [row] = await db.update(businessProducts).set(patch).where(eq(businessProducts.id, id)).returning();
  return row!;
}
export const updateProductPriceService = (actorId: string, id: string, priceKes: number | null) => updateProductService(actorId, id, { priceKes });
export const setProductNegotiableService = (actorId: string, id: string, isNegotiable: boolean) => updateProductService(actorId, id, { isNegotiable });
export const setProductStockService = (actorId: string, id: string, stock: number) => updateProductService(actorId, id, { stock });

export async function adjustProductStockService(actorId: string, id: string, delta: number) {
  await requireOwnedProductService(actorId, id);
  if (!Number.isInteger(delta)) fail("INVALID", "delta must be a whole number");
  const [row] = await db.update(businessProducts).set({ stock: sql`${businessProducts.stock} + ${delta}` })
    .where(and(eq(businessProducts.id, id), sql`${businessProducts.stock} + ${delta} >= 0`)).returning();
  return row ?? fail("CONFLICT", "Not enough stock");
}

async function setActive(actorId: string, id: string, isActive: boolean) {
  await requireOwnedProductService(actorId, id);
  const [row] = await db.update(businessProducts).set({ isActive }).where(eq(businessProducts.id, id)).returning();
  return row!;
}
export const activateProductService = (actorId: string, id: string) => setActive(actorId, id, true);
export const deactivateProductService = (actorId: string, id: string) => setActive(actorId, id, false);
export async function bulkSetProductsActiveService(actorId: string, businessId: string, ids: string[], isActive: boolean) {
  await requireOwnedBusiness(actorId, businessId);
  if (!ids.length) return [];
  return db.update(businessProducts).set({ isActive })
    .where(and(eq(businessProducts.businessId, businessId), inArray(businessProducts.id, ids), isNull(businessProducts.deletedAt))).returning();
}
export const bulkUpdatePricesService = (actorId: string, businessId: string, prices: { id: string; priceKes: number }[]) =>
  dbDirect.transaction(async (tx) => {
    await requireOwnedBusiness(actorId, businessId, tx);
    for (const { id, priceKes } of prices) {
      assertNonNegativeInt(priceKes, "priceKes");
      const [row] = await tx.update(businessProducts).set({ priceKes })
        .where(and(eq(businessProducts.id, id), eq(businessProducts.businessId, businessId), isNull(businessProducts.deletedAt))).returning();
      must(row, "Product");
    }
    return prices.length;
  });

export async function deleteProductService(actorId: string, id: string) {
  await requireOwnedProductService(actorId, id);
  await db.update(businessProducts).set({ deletedAt: new Date(), isActive: false }).where(eq(businessProducts.id, id));
}
export async function restoreProductService(actorId: string, id: string) {
  const [row] = await db.select().from(businessProducts).where(eq(businessProducts.id, id));
  await requireOwnedBusiness(actorId, must(row, "Product").businessId);
  const [restored] = await db.update(businessProducts).set({ deletedAt: null }).where(eq(businessProducts.id, id)).returning();
  return restored!;
}
export async function duplicateProductService(actorId: string, id: string) {
  const src = await requireOwnedProductService(actorId, id);
  return insertProduct(db, src.businessId, { ...pick(src, PRODUCT_FIELDS), title: `${src.title} (copy)` });
}
export async function recordProductViewService(id: string) {
  await db.update(businessProducts).set({ viewCount: sql`${businessProducts.viewCount} + 1`, updatedAt: sql`${businessProducts.updatedAt}` })
    .where(and(eq(businessProducts.id, id), eq(businessProducts.isActive, true), isNull(businessProducts.deletedAt)));
}
export async function listLowStockProductsService(actorId: string, businessId: string, threshold = 5) {
  await requireOwnedBusiness(actorId, businessId);
  return db.select().from(businessProducts)
    .where(and(eq(businessProducts.businessId, businessId), isNull(businessProducts.deletedAt), lte(businessProducts.stock, threshold)))
    .orderBy(asc(businessProducts.stock));
}
export const listOutOfStockProductsService = (actorId: string, businessId: string) => listLowStockProductsService(actorId, businessId, 0);
export async function getProductStatsService(actorId: string, businessId: string) {
  await requireOwnedBusiness(actorId, businessId);
  const [row] = await db.select({
    total,
    active: sql<number>`count(*) filter (where ${businessProducts.isActive})`.mapWith(Number),
    views: sql<number>`coalesce(sum(${businessProducts.viewCount}), 0)`.mapWith(Number),
    stockValueKes: sql<number>`coalesce(sum(${businessProducts.stock}::bigint * coalesce(${businessProducts.priceKes}, 0)), 0)`.mapWith(Number),
  }).from(businessProducts).where(and(eq(businessProducts.businessId, businessId), isNull(businessProducts.deletedAt)));
  return row!;
}

/* =========================================================
   PRODUCT IMAGES
   ========================================================= */

export const MAX_IMAGES = 10;

export const listProductImagesService = (productId: string) =>
  db.select().from(businessProductImages)
    .where(eq(businessProductImages.productId, productId))
    .orderBy(asc(businessProductImages.sortOrder), asc(businessProductImages.createdAt));

async function getImage(imageId: string) {
  const [row] = await db.select().from(businessProductImages).where(eq(businessProductImages.id, imageId));
  return must(row, "Image");
}
export async function getProductImageService(actorId: string, imageId: string) {
  const image = await getImage(imageId);
  await requireOwnedProductService(actorId, image.productId);
  return image;
}

async function applyCover(tx: Tx, productId: string, imageId?: string) {
  const rows = await tx.select().from(businessProductImages)
    .where(eq(businessProductImages.productId, productId))
    .orderBy(asc(businessProductImages.sortOrder), asc(businessProductImages.createdAt));
  const cover = rows.find((r) => r.id === imageId) ?? rows.find((r) => r.isCover) ?? rows[0];
  await tx.update(businessProductImages).set({ isCover: sql`${businessProductImages.id} = ${cover?.id ?? null}` }).where(eq(businessProductImages.productId, productId));
  await tx.update(businessProducts).set({ coverImageUrl: cover?.url ?? null }).where(eq(businessProducts.id, productId));
}

export const addProductImagesService = (actorId: string, productId: string, urls: string[]) =>
  dbDirect.transaction(async (tx) => {
    await requireOwnedProductService(actorId, productId, tx);
    const existing = await tx.select().from(businessProductImages).where(eq(businessProductImages.productId, productId));
    if (!urls.length || existing.length + urls.length > MAX_IMAGES) fail("INVALID", `A product can have 1-${MAX_IMAGES} images`);
    const start = Math.max(-1, ...existing.map((x) => x.sortOrder)) + 1;
    const rows = await tx.insert(businessProductImages).values(urls.map((url, n) => ({ productId, url, sortOrder: start + n }))).returning();
    await applyCover(tx, productId);
    return rows;
  });
export const addProductImageService = async (actorId: string, productId: string, url: string) =>
  (await addProductImagesService(actorId, productId, [url]))[0]!;

export async function updateProductImageService(actorId: string, imageId: string, url: string) {
  const image = await getProductImageService(actorId, imageId);
  return dbDirect.transaction(async (tx) => {
    const [row] = await tx.update(businessProductImages).set({ url }).where(eq(businessProductImages.id, imageId)).returning();
    await applyCover(tx, image.productId);
    return row!;
  });
}
export async function setCoverImageService(actorId: string, imageId: string) {
  const image = await getProductImageService(actorId, imageId);
  await dbDirect.transaction((tx) => applyCover(tx, image.productId, imageId));
}
export const reorderProductImagesService = (actorId: string, productId: string, orderedIds: string[]) =>
  dbDirect.transaction(async (tx) => {
    await requireOwnedProductService(actorId, productId, tx);
    for (const [sortOrder, id] of orderedIds.entries())
      await tx.update(businessProductImages).set({ sortOrder }).where(and(eq(businessProductImages.id, id), eq(businessProductImages.productId, productId)));
  });
export async function deleteProductImageService(actorId: string, imageId: string) {
  const image = await getProductImageService(actorId, imageId);
  await dbDirect.transaction(async (tx) => {
    await tx.delete(businessProductImages).where(eq(businessProductImages.id, imageId));
    await applyCover(tx, image.productId);
  });
}
export const deleteAllProductImagesService = (actorId: string, productId: string) =>
  dbDirect.transaction(async (tx) => {
    await requireOwnedProductService(actorId, productId, tx);
    await tx.delete(businessProductImages).where(eq(businessProductImages.productId, productId));
    await applyCover(tx, productId);
  });

/* =========================================================
   CAMPAIGNS
   ========================================================= */

type CampaignStatus = TSelectBusinessCampaign["status"];
export type Placement = TSelectBusinessCampaign["placement"];
export type TargetScope = TSelectBusinessCampaign["targetScope"];

export const DAILY_RATE_KES: Record<Placement, number> = { home_banner: 500, category_top: 300, product_spotlight: 200, search_boost: 150 };
export const NATIONWIDE_DAILY_MULTIPLIER = 8;

export function quoteCampaignPriceService(q: { placement: Placement; targetScope: TargetScope; campusCount?: number; startsAt: Date; endsAt: Date }) {
  const days = Math.ceil((q.endsAt.getTime() - q.startsAt.getTime()) / 86_400_000);
  if (!(days > 0 && days <= 180)) fail("INVALID", "Campaign must run for 1-180 days");
  const units = q.targetScope === "nationwide" ? NATIONWIDE_DAILY_MULTIPLIER : q.campusCount ?? 0;
  if (units < 1) fail("INVALID", "Select at least one campus");
  return { days, amountKes: days * DAILY_RATE_KES[q.placement] * units };
}

export async function requireOwnedCampaignService(actorId: string, id: string, ex: Executor = db) {
  const [row] = await ex.select().from(businessCampaigns).where(eq(businessCampaigns.id, id)).for("update");
  const campaign = must(row, "Campaign");
  await requireOwnedBusiness(actorId, campaign.businessId, ex);
  return campaign;
}

const editDraft = <T>(actorId: string, id: string, fn: (tx: Tx, campaign: TSelectBusinessCampaign) => Promise<T>) =>
  dbDirect.transaction(async (tx) => {
    const campaign = await requireOwnedCampaignService(actorId, id, tx);
    if (campaign.status !== "draft") fail("CONFLICT", "Only draft campaigns can be edited");
    return fn(tx, campaign);
  });

async function reprice(tx: Tx, id: string) {
  const [campaign] = await tx.select().from(businessCampaigns).where(eq(businessCampaigns.id, id));
  const targets = await tx.select().from(businessCampaignCampuses).where(eq(businessCampaignCampuses.campaignId, id));
  const amountKes = campaign!.targetScope === "campus_specific" && !targets.length ? 0
    : quoteCampaignPriceService({ ...campaign!, campusCount: targets.length }).amountKes;
  const [row] = await tx.update(businessCampaigns).set({ amountKes }).where(eq(businessCampaigns.id, id)).returning();
  return row!;
}

async function replaceCampuses(tx: Tx, id: string, scope: TargetScope, campusIds: string[]) {
  const ids = [...new Set(campusIds)];
  if (scope === "nationwide" && ids.length) fail("INVALID", "Nationwide campaigns don't take a campus list");
  for (const cid of ids) {
    const c = await getActiveCampusByIdService(cid);
    if (!c) fail("INVALID", "Unknown or inactive campus");
  }
  await tx.delete(businessCampaignCampuses).where(eq(businessCampaignCampuses.campaignId, id));
  if (ids.length) await tx.insert(businessCampaignCampuses).values(ids.map((campusId) => ({ campaignId: id, campusId })));
}

async function replaceProducts(tx: Tx, id: string, businessId: string, productIds: string[]) {
  const ids = [...new Set(productIds)];
  if (ids.length) {
    const found = await tx.select().from(businessProducts)
      .where(and(inArray(businessProducts.id, ids), eq(businessProducts.businessId, businessId), isNull(businessProducts.deletedAt)));
    if (found.length !== ids.length) fail("INVALID", "Products must belong to this business");
  }
  await tx.delete(businessCampaignProducts).where(eq(businessCampaignProducts.campaignId, id));
  if (ids.length) await tx.insert(businessCampaignProducts).values(ids.map((productId) => ({ campaignId: id, productId })));
}

export type CampaignInput = {
  name: string; description?: string | null; targetScope: TargetScope; placement?: Placement;
  startsAt: Date; endsAt: Date; campusIds?: string[]; productIds?: string[];
};

export const createCampaignService = (actorId: string, businessId: string, input: CampaignInput) =>
  dbDirect.transaction(async (tx) => {
    await requireOwnedBusiness(actorId, businessId, tx);
    assertText(input.name, "name");
    const [row] = await tx.insert(businessCampaigns).values({
      ...pick(input, ["name", "description", "targetScope", "placement", "startsAt", "endsAt"]),
      name: input.name, targetScope: input.targetScope, startsAt: input.startsAt, endsAt: input.endsAt,
      businessId, createdById: actorId, amountKes: 0,
    }).returning();
    await replaceCampuses(tx, row!.id, input.targetScope, input.campusIds ?? []);
    await replaceProducts(tx, row!.id, businessId, input.productIds ?? []);
    return reprice(tx, row!.id);
  });

/** Uses relation `with` — no nested `where`. */
export async function getCampaignService(actorId: string, id: string) {
  await requireOwnedCampaignService(actorId, id);
  return must(await db.query.businessCampaigns.findFirst({
    where: eq(businessCampaigns.id, id),
    with: {
      business: true,
      campuses: { with: { campus: true } },
      products: { with: { product: true } },
      payments: true,
    },
  }), "Campaign");
}
export async function listCampaignsService(actorId: string, businessId: string, status?: CampaignStatus, page: PageInput = {}) {
  await requireOwnedBusiness(actorId, businessId);
  return db.select().from(businessCampaigns)
    .where(and(eq(businessCampaigns.businessId, businessId), status ? eq(businessCampaigns.status, status) : undefined))
    .orderBy(desc(businessCampaigns.createdAt)).limit(paging(page).limit).offset(paging(page).offset);
}
export const listDraftCampaignsService = (actorId: string, businessId: string) => listCampaignsService(actorId, businessId, "draft");
export const listActiveCampaignsService = (actorId: string, businessId: string) => listCampaignsService(actorId, businessId, "active");
export const listPausedCampaignsService = (actorId: string, businessId: string) => listCampaignsService(actorId, businessId, "paused");
export const listExpiredCampaignsService = (actorId: string, businessId: string) => listCampaignsService(actorId, businessId, "expired");
export async function adminListCampaignsService(adminId: string, status?: CampaignStatus, page: PageInput = {}) {
  await requireAdmin(adminId);
  return db.select().from(businessCampaigns)
    .where(status ? eq(businessCampaigns.status, status) : undefined)
    .orderBy(desc(businessCampaigns.createdAt)).limit(paging(page).limit).offset(paging(page).offset);
}

export const updateCampaignDetailsService = (actorId: string, id: string, input: { name?: string; description?: string | null }) =>
  editDraft(actorId, id, async (tx) => {
    assertText(input.name, "name");
    const [row] = await tx.update(businessCampaigns).set(pick(input, ["name", "description"])).where(eq(businessCampaigns.id, id)).returning();
    return row!;
  });
export const rescheduleCampaignService = (actorId: string, id: string, startsAt: Date, endsAt: Date) =>
  editDraft(actorId, id, async (tx) => {
    await tx.update(businessCampaigns).set({ startsAt, endsAt }).where(eq(businessCampaigns.id, id));
    return reprice(tx, id);
  });
export const changeCampaignPlacementService = (actorId: string, id: string, placement: Placement) =>
  editDraft(actorId, id, async (tx) => {
    await tx.update(businessCampaigns).set({ placement }).where(eq(businessCampaigns.id, id));
    return reprice(tx, id);
  });
export const changeCampaignScopeService = (actorId: string, id: string, targetScope: TargetScope, campusIds: string[] = []) =>
  editDraft(actorId, id, async (tx) => {
    await tx.update(businessCampaigns).set({ targetScope }).where(eq(businessCampaigns.id, id));
    await replaceCampuses(tx, id, targetScope, campusIds);
    return reprice(tx, id);
  });

export const setCampaignCampusesService = (actorId: string, id: string, campusIds: string[]) =>
  editDraft(actorId, id, async (tx, campaign) => {
    await replaceCampuses(tx, id, campaign.targetScope, campusIds);
    return reprice(tx, id);
  });
const campusIdsOf = async (id: string) =>
  (await db.select().from(businessCampaignCampuses).where(eq(businessCampaignCampuses.campaignId, id))).map((r) => r.campusId);
export const addCampaignCampusService = async (actorId: string, id: string, campusId: string) =>
  setCampaignCampusesService(actorId, id, [...(await campusIdsOf(id)), campusId]);
export const removeCampaignCampusService = async (actorId: string, id: string, campusId: string) =>
  setCampaignCampusesService(actorId, id, (await campusIdsOf(id)).filter((x) => x !== campusId));

/** Uses relation `with`. */
export async function listCampaignCampusesService(actorId: string, id: string) {
  await requireOwnedCampaignService(actorId, id);
  return db.query.businessCampaignCampuses.findMany({
    where: eq(businessCampaignCampuses.campaignId, id),
    with: { campus: true },
  });
}

export const setCampaignProductsService = (actorId: string, id: string, productIds: string[]) =>
  editDraft(actorId, id, (tx, campaign) => replaceProducts(tx, id, campaign.businessId, productIds));
const productIdsOf = async (id: string) =>
  (await db.select().from(businessCampaignProducts).where(eq(businessCampaignProducts.campaignId, id))).map((r) => r.productId);
export const addCampaignProductService = async (actorId: string, id: string, productId: string) =>
  setCampaignProductsService(actorId, id, [...(await productIdsOf(id)), productId]);
export const removeCampaignProductService = async (actorId: string, id: string, productId: string) =>
  setCampaignProductsService(actorId, id, (await productIdsOf(id)).filter((x) => x !== productId));

/** Uses relation `with`. */
export async function listCampaignProductsService(actorId: string, id: string) {
  await requireOwnedCampaignService(actorId, id);
  return db.query.businessCampaignProducts.findMany({
    where: eq(businessCampaignProducts.campaignId, id),
    with: { product: true },
  });
}

async function move(actorId: string, id: string, from: CampaignStatus[], to: CampaignStatus, check?: (tx: Tx, x: TSelectBusinessCampaign) => Promise<void> | void) {
  return dbDirect.transaction(async (tx) => {
    const campaign = await requireOwnedCampaignService(actorId, id, tx);
    if (!from.includes(campaign.status)) fail("CONFLICT", `Cannot move a ${campaign.status} campaign to ${to}`);
    await check?.(tx, campaign);
    const [row] = await tx.update(businessCampaigns).set({ status: to }).where(eq(businessCampaigns.id, id)).returning();
    return row!;
  });
}
export const submitCampaignForPaymentService = (actorId: string, id: string) =>
  move(actorId, id, ["draft"], "pending_payment", async (tx, x) => {
    const business = await requireOwnedBusiness(actorId, x.businessId, tx);
    if (business.status !== "active") fail("CONFLICT", "The business must be approved first");
    if (x.amountKes <= 0) fail("INVALID", "Select campuses before submitting");
    if (x.endsAt <= new Date()) fail("INVALID", "The end date has passed");
  });
export const revertCampaignToDraftService = (actorId: string, id: string) => move(actorId, id, ["pending_payment"], "draft");
export const pauseCampaignService = (actorId: string, id: string) => move(actorId, id, ["active"], "paused");
export const resumeCampaignService = (actorId: string, id: string) =>
  move(actorId, id, ["paused"], "active", (_tx, x) => { if (x.endsAt <= new Date()) fail("CONFLICT", "Campaign has ended"); });
export const cancelCampaignService = (actorId: string, id: string) => move(actorId, id, ["draft", "pending_payment", "active", "paused"], "cancelled");

export async function deleteDraftCampaignService(actorId: string, id: string) {
  await editDraft(actorId, id, (tx) => tx.delete(businessCampaigns).where(eq(businessCampaigns.id, id)));
}
export async function duplicateCampaignService(actorId: string, id: string, startsAt: Date, endsAt: Date) {
  const src = await requireOwnedCampaignService(actorId, id);
  return createCampaignService(actorId, src.businessId, {
    name: `${src.name} (copy)`, description: src.description, targetScope: src.targetScope, placement: src.placement,
    startsAt, endsAt, campusIds: await campusIdsOf(id), productIds: await productIdsOf(id),
  });
}
export const expireEndedCampaignsService = (now = new Date()) =>
  db.update(businessCampaigns).set({ status: "expired" })
    .where(and(inArray(businessCampaigns.status, ["active", "paused"]), lte(businessCampaigns.endsAt, now)))
    .returning({ id: businessCampaigns.id });

/* =========================================================
   AD SERVING & TRACKING
   ========================================================= */

const running = (now = new Date()) =>
  and(eq(businessCampaigns.status, "active"), lte(businessCampaigns.startsAt, now), gt(businessCampaigns.endsAt, now))!;

/**
 * Uses relation `with` for business + products.
 * Campus-targeting narrowing done in JS (nested `where` isn't allowed in `with`).
 */
export async function getActivePlacementsService(opts: { placement: Placement; campusId?: string; categoryId?: string; limit?: number }) {
  // Pre-resolve campus -> campaign ids so the outer where can stay SQL-safe
  let campusCampaignIds: string[] | null = null;
  if (opts.campusId) {
    const rows = await db.select({ id: businessCampaignCampuses.campaignId })
      .from(businessCampaignCampuses)
      .where(eq(businessCampaignCampuses.campusId, opts.campusId));
    campusCampaignIds = rows.map((r) => r.id);
  }

  const targeted = opts.campusId
    ? or(
        eq(businessCampaigns.targetScope, "nationwide"),
        campusCampaignIds!.length ? inArray(businessCampaigns.id, campusCampaignIds!) : sql`false`
      )
    : eq(businessCampaigns.targetScope, "nationwide");

  const rows = await db.query.businessCampaigns.findMany({
    where: and(
      running(),
      eq(businessCampaigns.placement, opts.placement),
      targeted
      // NOTE: businesses.* is NOT in this query's FROM clause, so we
      // cannot reference it here. Business-level checks happen below.
    ),
    with: {
      business: true,
      products: { with: { product: true } },
    },
    columns: { id: true, name: true, description: true, placement: true },
    limit: paging({ limit: opts.limit ?? 5 }).limit,
    orderBy: sql`random()`,
  });

  return rows
    .filter((x) => x.business && x.business.status === "active" && !x.business.deletedAt)
    .filter((x) => !opts.categoryId || x.business?.categoryId === opts.categoryId)
    .map((x) => ({
      ...x,
      products: x.products
        .map((l) => l.product)
        .filter((p) => p && p.isActive && !p.deletedAt),
    }));
}
export const getHomeBannersService = (campusId?: string) => getActivePlacementsService({ placement: "home_banner", campusId });
export const getCategoryTopPlacementsService = (categoryId: string, campusId?: string) => getActivePlacementsService({ placement: "category_top", categoryId, campusId });
export const getProductSpotlightsService = (campusId?: string) => getActivePlacementsService({ placement: "product_spotlight", campusId, limit: 10 });
export const getSearchBoostsService = (campusId?: string, categoryId?: string) => getActivePlacementsService({ placement: "search_boost", campusId, categoryId, limit: 3 });

async function bump(ids: string[], field: "impressionCount" | "clickCount" | "callCount") {
  if (!ids.length) return;
  await db.update(businessCampaigns)
    .set({ [field]: sql`${businessCampaigns[field]} + 1`, updatedAt: sql`${businessCampaigns.updatedAt}` })
    .where(and(inArray(businessCampaigns.id, ids), running()));
}
export const recordImpressionsService = (campaignIds: string[]) => bump([...new Set(campaignIds)], "impressionCount");
export const recordClickService = (campaignId: string) => bump([campaignId], "clickCount");
export const recordCallService = (campaignId: string) => bump([campaignId], "callCount");

/* =========================================================
   CAMPAIGN PAYMENTS
   ========================================================= */

const forCampaigns = eq(payments.purpose, "business_campaign");
type Method = TSelectPayment["method"];

export const initiateCampaignPaymentService = (actorId: string, campaignId: string, method: Method = "mpesa", phone?: string) =>
  dbDirect.transaction(async (tx) => {
    const campaign = await requireOwnedCampaignService(actorId, campaignId, tx);
    if (campaign.status !== "pending_payment") fail("CONFLICT", "Campaign is not awaiting payment");
    if (method === "mpesa" && !phone) fail("INVALID", "M-Pesa needs a phone number");
    const open = await tx.select().from(payments)
      .where(and(eq(payments.businessCampaignId, campaignId), inArray(payments.status, ["pending", "processing"])));
    if (open.some((x) => Date.now() - x.createdAt.getTime() < 120_000)) fail("CONFLICT", "A payment is already in progress");
    const [row] = await tx.insert(payments).values({
      payerId: actorId, purpose: "business_campaign", amountKes: campaign.amountKes, method, phone, businessCampaignId: campaignId,
    }).returning();
    return row!;
  });

export async function attachProviderRefService(paymentId: string, providerRef: string) {
  const [row] = await db.update(payments).set({ providerRef, status: "processing" })
    .where(and(eq(payments.id, paymentId), forCampaigns, eq(payments.status, "pending"))).returning();
  return must(row, "Pending payment");
}
export async function getPaymentByProviderRefService(providerRef: string) {
  const [row] = await db.select().from(payments).where(and(eq(payments.providerRef, providerRef), forCampaigns));
  return must(row, "Payment");
}

export const confirmCampaignPaymentService = (providerRef: string, paidAmountKes: number) =>
  dbDirect.transaction(async (tx) => {
    const [payment] = await tx.select().from(payments).where(and(eq(payments.providerRef, providerRef), forCampaigns)).for("update");
    const pay = must(payment, "Payment");
    if (["succeeded", "held", "refunded"].includes(pay.status)) return pay;
    const [campaign] = pay.businessCampaignId
      ? await tx.select().from(businessCampaigns).where(eq(businessCampaigns.id, pay.businessCampaignId)).for("update")
      : [];
    const ok = campaign?.status === "pending_payment"
      && paidAmountKes === pay.amountKes
      && paidAmountKes === campaign.amountKes
      && campaign.endsAt > new Date();
    const [row] = await tx.update(payments).set({ status: ok ? "succeeded" : "held", paidAt: new Date() }).where(eq(payments.id, pay.id)).returning();
    if (ok) await tx.update(businessCampaigns).set({ status: "active" }).where(eq(businessCampaigns.id, campaign.id));
    await notify(tx, pay.payerId, ok ? "Campaign is live" : "Payment on hold", ok ? campaign.name : "We received your payment but need to review it.", "payment", { paymentId: pay.id });
    return row!;
  });

export async function markPaymentFailedService(providerRef: string) {
  const [row] = await db.update(payments).set({ status: "failed" })
    .where(and(eq(payments.providerRef, providerRef), forCampaigns, inArray(payments.status, ["pending", "processing"]))).returning();
  return row ?? null;
}

export const recordCampaignRefundService = (adminId: string, paymentId: string, reason: string) =>
  dbDirect.transaction(async (tx) => {
    await requireAdmin(adminId, tx);
    const [row] = await tx.update(payments).set({ status: "refunded" })
      .where(and(eq(payments.id, paymentId), forCampaigns, inArray(payments.status, ["succeeded", "held"]))).returning();
    const pay = row ?? fail("CONFLICT", "Payment cannot be refunded");
    if (pay.businessCampaignId) {
      const paidElsewhere = await tx.select().from(payments)
        .where(and(eq(payments.businessCampaignId, pay.businessCampaignId), eq(payments.status, "succeeded")));
      if (!paidElsewhere.length) {
        await tx.update(businessCampaigns).set({ status: "cancelled" }).where(eq(businessCampaigns.id, pay.businessCampaignId));
      }
    }
    await audit(tx, adminId, "payment.refund", "payment", paymentId, { reason });
    await notify(tx, pay.payerId, "Payment refunded", reason, "payment");
    return pay;
  });

export async function listCampaignPaymentsService(actorId: string, campaignId: string) {
  await requireOwnedCampaignService(actorId, campaignId);
  return db.select().from(payments).where(eq(payments.businessCampaignId, campaignId)).orderBy(desc(payments.createdAt));
}

/** Uses relation `with` (nested `where` not allowed — filters applied in JS). */
export async function listBusinessPaymentsService(actorId: string, businessId: string) {
  await requireOwnedBusiness(actorId, businessId);
  const campaignRows = await db.query.businessCampaigns.findMany({
    where: eq(businessCampaigns.businessId, businessId),
    with: { payments: true },
  });
  return campaignRows
    .flatMap((c) => c.payments.map((p) => ({ ...p, campaignName: c.name })))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function listHeldPaymentsService(adminId: string) {
  await requireAdmin(adminId);
  return db.select().from(payments).where(and(forCampaigns, eq(payments.status, "held"))).orderBy(desc(payments.createdAt));
}
export const expireStalePaymentsService = (olderThanMinutes = 30) =>
  db.update(payments).set({ status: "failed" })
    .where(and(forCampaigns, inArray(payments.status, ["pending", "processing"]), lt(payments.createdAt, new Date(Date.now() - olderThanMinutes * 60_000))))
    .returning({ id: payments.id });

/* =========================================================
   ANALYTICS
   ========================================================= */

const sum = (col: unknown) => sql<number>`coalesce(sum(${col}), 0)`.mapWith(Number);
const paid = and(eq(payments.purpose, "business_campaign"), eq(payments.status, "succeeded"))!;
const rate = (a: number, b: number) => (b ? Number(((a / b) * 100).toFixed(2)) : 0);

export async function getCampaignPerformanceService(actorId: string, campaignId: string) {
  const x = await requireOwnedCampaignService(actorId, campaignId);
  return {
    impressions: x.impressionCount, clicks: x.clickCount, calls: x.callCount,
    clickThroughRate: rate(x.clickCount, x.impressionCount), callRate: rate(x.callCount, x.clickCount),
    costPerClickKes: x.clickCount && x.status !== "draft" ? Number((x.amountKes / x.clickCount).toFixed(2)) : null,
  };
}
export async function getCampaignTotalsService(actorId: string, businessId: string) {
  await requireOwnedBusiness(actorId, businessId);
  const [row] = await db.select({
    campaigns: total,
    impressions: sum(businessCampaigns.impressionCount),
    clicks: sum(businessCampaigns.clickCount),
    calls: sum(businessCampaigns.callCount),
  }).from(businessCampaigns).where(eq(businessCampaigns.businessId, businessId));
  return { ...row!, clickThroughRate: rate(row!.clicks, row!.impressions) };
}

/** Uses relation `with` — filters applied in JS. */
export async function getBusinessSpendService(actorId: string, businessId: string) {
  await requireOwnedBusiness(actorId, businessId);
  const campaignRows = await db.query.businessCampaigns.findMany({
    where: eq(businessCampaigns.businessId, businessId),
    with: { payments: true },
  });
  const all = campaignRows
    .flatMap((c) => c.payments)
    .filter((p) => p.purpose === "business_campaign" && p.status === "succeeded");
  return {
    spentKes: all.reduce((s, p) => s + p.amountKes, 0),
    payments: all.length,
  };
}
export async function getTopViewedProductsService(actorId: string, businessId: string, limit = 10) {
  await requireOwnedBusiness(actorId, businessId);
  return db.select().from(businessProducts)
    .where(and(eq(businessProducts.businessId, businessId), isNull(businessProducts.deletedAt)))
    .orderBy(desc(businessProducts.viewCount)).limit(paging({ limit }).limit);
}
export async function getBusinessDashboardService(actorId: string, businessId: string) {
  const business = await requireOwnedBusiness(actorId, businessId);
  const [campaigns, spend, topProducts] = await Promise.all([
    getCampaignTotalsService(actorId, businessId),
    getBusinessSpendService(actorId, businessId),
    getTopViewedProductsService(actorId, businessId, 5),
  ]);
  return { business, campaigns, spend, topProducts };
}
export async function getCampaignsEndingSoonService(actorId: string, businessId: string, days = 3) {
  await requireOwnedBusiness(actorId, businessId);
  return db.select().from(businessCampaigns)
    .where(and(
      eq(businessCampaigns.businessId, businessId),
      eq(businessCampaigns.status, "active"),
      gt(businessCampaigns.endsAt, new Date()),
      lte(businessCampaigns.endsAt, new Date(Date.now() + days * 86_400_000)),
    )).orderBy(asc(businessCampaigns.endsAt));
}
export async function getAdRevenueService(adminId: string, from: Date, to: Date) {
  await requireAdmin(adminId);
  const [row] = await db.select({ revenueKes: sum(payments.amountKes), payments: total }).from(payments)
    .where(and(paid, sql`${payments.paidAt} >= ${from.toISOString()} and ${payments.paidAt} < ${to.toISOString()}`));
  return row!;
}

/** Uses relation `with` — filters + group applied in JS. */
export async function getRevenueByPlacementService(adminId: string) {
  await requireAdmin(adminId);
  const rows = await db.query.businessCampaigns.findMany({
    with: { payments: true },
  });
  const map = new Map<string, number>();
  for (const c of rows) {
    const rev = c.payments
      .filter((p) => p.purpose === "business_campaign" && p.status === "succeeded")
      .reduce((s, p) => s + p.amountKes, 0);
    map.set(c.placement, (map.get(c.placement) ?? 0) + rev);
  }
  return [...map.entries()].map(([placement, revenueKes]) => ({ placement, revenueKes }));
}

/** Uses relation `with` — filters + ranking applied in JS. */
export async function getTopSpendingBusinessesService(adminId: string, limit = 10) {
  await requireAdmin(adminId);
  const rows = await db.query.businesses.findMany({
    where: isNull(businesses.deletedAt),
    with: { campaigns: { with: { payments: true } } },
  });
  const ranked = rows.map((b) => ({
    businessId: b.id,
    name: b.name,
    spentKes: b.campaigns
      .flatMap((c) => c.payments)
      .filter((p) => p.purpose === "business_campaign" && p.status === "succeeded")
      .reduce((s, p) => s + p.amountKes, 0),
  }));
  ranked.sort((a, b) => b.spentKes - a.spentKes);
  return ranked.slice(0, limit);
}

/** Uses relation `with` — filters + group applied in JS. */
export async function getCampusCampaignReachService(adminId: string) {
  await requireAdmin(adminId);
  const rows = await db.query.businessCampaignCampuses.findMany({
    with: { campaign: true },
  });
  const map = new Map<string, number>();
  for (const r of rows) {
    if (!r.campaign || r.campaign.status !== "active") continue;
    map.set(r.campusId, (map.get(r.campusId) ?? 0) + 1);
  }
  return [...map.entries()].map(([campusId, campaigns]) => ({ campusId, campaigns }));
}

/* =========================================================
   ADMIN — MANUAL PAYMENT OVERRIDE
   ========================================================= */

export const adminSetPaymentStatusService = (
  adminId: string,
  paymentId: string,
  status: "succeeded" | "failed" | "held",
  reason: string
) =>
  dbDirect.transaction(async (tx) => {
    await requireAdmin(adminId, tx);

    const [found] = await tx.select().from(payments)
      .where(and(eq(payments.id, paymentId), forCampaigns)).for("update");
    const payment = must(found, "Payment");

    if (payment.status === "succeeded" || payment.status === "refunded") {
      fail("CONFLICT", `A ${payment.status} payment cannot be changed here`);
    }

    if (status === "succeeded") {
      const [campaign] = payment.businessCampaignId
        ? await tx.select().from(businessCampaigns)
            .where(eq(businessCampaigns.id, payment.businessCampaignId)).for("update")
        : [];
      if (campaign?.status !== "pending_payment" || campaign.endsAt <= new Date()) {
        fail("CONFLICT", "Campaign is not awaiting payment or has ended");
      }
      await tx.update(businessCampaigns).set({ status: "active" })
        .where(eq(businessCampaigns.id, campaign!.id));
    }

    const [row] = await tx.update(payments)
      .set({ status, paidAt: status === "failed" ? null : new Date() })
      .where(eq(payments.id, paymentId)).returning();

    await audit(tx, adminId, "payment.manual_status", "payment", paymentId, { from: payment.status, to: status, reason });
    await notify(tx, payment.payerId, "Payment updated", `Your payment is now ${status}.`, "payment", { paymentId });
    return row!;
  });

/** For when no payment row exists yet. Records a "manual" payment and activates. */
export const adminActivateCampaignService = (adminId: string, campaignId: string, reason: string) =>
  dbDirect.transaction(async (tx) => {
    await requireAdmin(adminId, tx);

    const [found] = await tx.select().from(businessCampaigns)
      .where(eq(businessCampaigns.id, campaignId)).for("update");
    const campaign = must(found, "Campaign");
    if (campaign.status !== "pending_payment" || campaign.endsAt <= new Date()) {
      fail("CONFLICT", "Campaign is not awaiting payment or has ended");
    }

    await tx.update(payments).set({ status: "failed" })
      .where(and(eq(payments.businessCampaignId, campaignId), inArray(payments.status, ["pending", "processing"])));

    const [payment] = await tx.insert(payments).values({
      payerId: campaign.createdById,
      purpose: "business_campaign",
      amountKes: campaign.amountKes,
      method: "manual",
      status: "succeeded",
      paidAt: new Date(),
      businessCampaignId: campaignId,
    }).returning();

    await tx.update(businessCampaigns).set({ status: "active" }).where(eq(businessCampaigns.id, campaignId));
    await audit(tx, adminId, "campaign.manual_activate", "campaign", campaignId, { reason });
    await notify(tx, campaign.createdById, "Campaign is live", campaign.name, "payment", { campaignId });
    return payment!;
  });

  
  export async function getPublicCampaignByIdService(id: string) {
  const campaign = await db.query.businessCampaigns.findFirst({
    where: and(
      eq(businessCampaigns.id, id),
      eq(businessCampaigns.status, "active"),
      lte(businessCampaigns.startsAt, new Date()),
      gt(businessCampaigns.endsAt, new Date())
    ),
    with: {
      business: {
        columns: {
          id: true,
          name: true,
          slug: true,
          logoUrl: true,
          coverUrl: true,
          isVerified: true,
          categoryId: true,
          primaryCampusId: true,
          scope: true,
          // ↓ add these two so the guard below can read them
          status: true,
          deletedAt: true,
        },
      },
      campuses: { with: { campus: true } },
      products: { with: { product: true } },
    },
  });
  if (!campaign) fail("NOT_FOUND", "Campaign not found");
  if (campaign!.business.status !== "active" || campaign!.business.deletedAt) {
    fail("NOT_FOUND", "Campaign not found");
  }
  return campaign!;
}