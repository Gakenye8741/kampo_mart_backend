// src/controllers/business.controller.ts

import { RequestHandler, Request, Response } from "express";
import crypto from "crypto";
import {
  activateProductService,
  addCampaignCampusService,
  addCampaignProductService,
  addProductImagesService,
  adjustProductStockService,
  adminListBusinessesService,
  adminListCampaignsService,
  approveBusinessService,
  approveCategorySuggestionService,
  bulkApproveBusinessesService,
  bulkCreateProductsService,
  bulkSetProductsActiveService,
  bulkUpdatePricesService,
  cancelCampaignService,
  changeBusinessCategoryService,
  changeCampaignPlacementService,
  changeCampaignScopeService,
  confirmCampaignPaymentService,
  countBusinessesByCampusService,
  countBusinessesByCategoryService,
  createBusinessCategoryService,
  createBusinessService,
  createCampaignService,
  createProductService,
  deactivateProductService,
  deleteAllProductImagesService,
  deleteBusinessService,
  deleteDraftCampaignService,
  deleteProductImageService,
  deleteProductService,
  duplicateCampaignService,
  duplicateProductService,
  getActivePlacementsService,
  getAdRevenueService,
  getBusinessAuditTrailService,
  getBusinessCategoryBySlugService,
  getBusinessCategoryTreeService,
  getBusinessContactsService,
  getBusinessDashboardService,
  getBusinessSpendService,
  getBusinessStatusCountsService,
  getCampaignPerformanceService,
  getCampaignService,
  getCampaignTotalsService,
  getCampaignsEndingSoonService,
  getCampusCampaignReachService,
  getMyBusinessService,
  getMyProductService,
  getProductByIdService,
  getProductBySlugService,
  getProductStatsService,
  getProfileCompletenessService,
  getPublicBusinessBySlugService,
  getRevenueByPlacementService,
  getTopSpendingBusinessesService,
  getTopViewedProductsService,
  getWhatsAppLinkService,
  initiateCampaignPaymentService,
  listBusinessCategoriesService,
  listBusinessPaymentsService,
  listCampaignCampusesService,
  listCampaignPaymentsService,
  listCampaignProductsService,
  listCampaignsService,
  listDeletedBusinessesService,
  listHeldPaymentsService,
  listLowStockProductsService,
  listMyBusinessesService,
  listMyCategorySuggestionsService,
  listMyDeletedBusinessesService,
  listMyProductsService,
  listPendingBusinessesService,
  listPendingCategorySuggestionsService,
  listProductImagesService,
  listRelatedProductsService,
  listSimilarBusinessesService,
  makeBusinessCountrywideService,
  moveBusinessToCampusService,
  pauseCampaignService,
  quoteCampaignPriceService,
  reactivateBusinessService,
  recordBusinessViewService,
  recordCallService,
  recordCampaignRefundService,
  recordClickService,
  recordImpressionsService,
  recordProductViewService,
  rejectBusinessService,
  rejectCategorySuggestionService,
  removeBusinessService,
  removeCampaignCampusService,
  removeCampaignProductService,
  reorderProductImagesService,
  rescheduleCampaignService,
  restoreBusinessService,
  restoreProductService,
  resubmitBusinessService,
  resumeCampaignService,
  revertCampaignToDraftService,
  searchBusinessesService,
  searchProductsService,
  setCampaignCampusesService,
  setCampaignProductsService,
  setCoverImageService,
  setProductStockService,
  submitCampaignForPaymentService,
  suggestBusinessCategoryService,
  suspendBusinessService,
  transferBusinessOwnershipService,
  unverifyBusinessService,
  updateBusinessCategoryService,
  updateBusinessContactsService,
  updateBusinessService,
  updateCampaignDetailsService,
  updateProductImageService,
  updateProductPriceService,
  updateProductService,
  verifyBusinessService,
  BusinessError,
  adminActivateCampaignService,
  adminSetPaymentStatusService,
  getPublicCampaignByIdService,
} from "./business.service";
import {
  addProductImagesValidator,
  adjustProductStockValidator,
  adminListBusinessesValidator,
  adminPaymentStatusValidator,
  attachProviderRefValidator,
  bulkApproveValidator,
  bulkCreateProductsValidator,
  bulkSetProductsActiveValidator,
  bulkUpdatePricesValidator,
  changeBusinessCategoryValidator,
  changePlacementValidator,
  changeScopeValidator,
  confirmPaymentValidator,
  createBusinessValidator,
  createCampaignValidator,
  createCategoryValidator,
  createProductValidator,
  dateRangeValidator,
  endingSoonValidator,
  idParamValidator,
  initiatePaymentValidator,
  listCampaignsValidator,
  lowStockQueryValidator,
  moderationReasonValidator,
  moveBusinessToCampusValidator,
  paginationValidator,
  placementsQueryValidator,
  quoteCampaignValidator,
  recordImpressionsValidator,
  refundPaymentValidator,
  reorderImagesValidator,
  rescheduleCampaignValidator,
  searchBusinessesValidator,
  searchProductsValidator,
  setCampaignProductsValidator,
  setCampusesValidator,
  setProductStockValidator,
  slugParamValidator,
  suggestCategoryValidator,
  transferBusinessValidator,
  updateBusinessContactsValidator,
  updateBusinessValidator,
  updateCampaignValidator,
  updateCategoryValidator,
  updateProductImageValidator,
  updateProductPriceValidator,
  updateProductValidator,
} from "../../validators/business.validator";

/* =========================================================
   UTILS
   ========================================================= */

/** Set by your auth middleware */
const getUserId = (req: Request): string => {
  const user = (req as Request & { user?: { id: string } }).user;
  if (!user) throw new BusinessError("Not authenticated.", "FORBIDDEN", 401);
  return user.id;
};

const idParam = (req: Request, name: string): string => {
  const parsed = idParamValidator.safeParse({ id: req.params[name] });
  if (!parsed.success) throw new BusinessError(`Invalid ${name}.`, "INVALID");
  return parsed.data.id;
};

const slugParam = (req: Request, name: string): string => {
  const parsed = slugParamValidator.safeParse({ slug: req.params[name] });
  if (!parsed.success) throw new BusinessError(`Invalid ${name}.`, "INVALID");
  return parsed.data.slug;
};

const isCallbackSecret = (value: unknown): boolean => {
  const secret = process.env.PAYMENT_CALLBACK_SECRET;
  if (!secret || typeof value !== "string") return false;
  const a = Buffer.from(value);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

/** Map BusinessError → HTTP; anything else → 500 */
const sendError = (res: Response, err: unknown): void => {
  if (err instanceof BusinessError) {
    res.status(err.httpStatus).json({ error: err.message, code: err.code });
    return;
  }
  console.error("[BUSINESS UNHANDLED]", err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
};

/* =========================================================
   BUSINESS — PUBLIC
   ========================================================= */

export const searchBusinesses: RequestHandler = async (req, res) => {
  try {
    const parsed = searchBusinessesValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const result = await searchBusinessesService(data);
    return void res.status(200).json({ message: "Businesses fetched.", result });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getBusinessBySlug: RequestHandler = async (req, res) => {
  try {
    const slug = slugParam(req, "slug");
    const business = await getPublicBusinessBySlugService(slug);
    return void res.status(200).json({ message: "Business fetched.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getSimilarBusinesses: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    const businesses = await listSimilarBusinessesService(id);
    return void res.status(200).json({ message: "Similar businesses fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getBusinessContacts: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    const contacts = await getBusinessContactsService(id);
    return void res.status(200).json({ message: "Contacts fetched.", contacts });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getWhatsAppLink: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    const link = await getWhatsAppLinkService(id);
    return void res.status(200).json({ message: "WhatsApp link fetched.", link });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordBusinessView: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    await recordBusinessViewService(id);
    return void res.status(200).json({ message: "View recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const countByCategory: RequestHandler = async (req, res) => {
  try {
    const counts = await countBusinessesByCategoryService();
    return void res.status(200).json({ message: "Counts fetched.", counts });
  } catch (err) {
    return sendError(res, err);
  }
};

export const countByCampus: RequestHandler = async (req, res) => {
  try {
    const counts = await countBusinessesByCampusService();
    return void res.status(200).json({ message: "Counts fetched.", counts });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   BUSINESS — OWNER
   ========================================================= */

export const createBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = createBusinessValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await createBusinessService(userId, data);
    return void res.status(201).json({ message: "Business submitted for review.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMyBusinesses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businesses = await listMyBusinessesService(userId);
    return void res.status(200).json({ message: "Businesses fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMyDeletedBusinesses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businesses = await listMyDeletedBusinessesService(userId);
    return void res.status(200).json({ message: "Deleted businesses fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMyBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await getMyBusinessService(userId, id);
    return void res.status(200).json({ message: "Business fetched.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = updateBusinessValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await updateBusinessService(userId, id, data);
    return void res.status(200).json({ message: "Business updated.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateContacts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = updateBusinessContactsValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await updateBusinessContactsService(userId, id, data);
    return void res.status(200).json({ message: "Contacts updated.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const changeCategory: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = changeBusinessCategoryValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await changeBusinessCategoryService(userId, id, data.categoryId);
    return void res.status(200).json({ message: "Category updated.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const makeCountrywide: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await makeBusinessCountrywideService(userId, id);
    return void res.status(200).json({ message: "Business is now countrywide.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const moveToCampus: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = moveBusinessToCampusValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await moveBusinessToCampusService(userId, id, data.campusId);
    return void res.status(200).json({ message: "Business moved.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    await deleteBusinessService(userId, id);
    return void res.status(200).json({ message: "Business deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const restoreBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await restoreBusinessService(userId, id);
    return void res.status(200).json({ message: "Business restored.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const resubmitBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await resubmitBusinessService(userId, id);
    return void res.status(200).json({ message: "Business resubmitted.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCompleteness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const completeness = await getProfileCompletenessService(userId, id);
    return void res.status(200).json({ message: "Completeness fetched.", completeness });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   ADMIN — BUSINESSES
   ========================================================= */

export const adminListBusinesses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = adminListBusinessesValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const businesses = await adminListBusinessesService(userId, data.status, data);
    return void res.status(200).json({ message: "Businesses fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listPendingBusinesses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = paginationValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const businesses = await listPendingBusinessesService(userId, data);
    return void res.status(200).json({ message: "Pending businesses fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listDeletedBusinesses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = paginationValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const businesses = await listDeletedBusinessesService(userId, data);
    return void res.status(200).json({ message: "Deleted businesses fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getStatusCounts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const counts = await getBusinessStatusCountsService(userId);
    return void res.status(200).json({ message: "Counts fetched.", counts });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getAuditTrail: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const logs = await getBusinessAuditTrailService(userId, id);
    return void res.status(200).json({ message: "Audit trail fetched.", logs });
  } catch (err) {
    return sendError(res, err);
  }
};

export const approveBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await approveBusinessService(userId, id);
    return void res.status(200).json({ message: "Business approved.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const bulkApprove: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = bulkApproveValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const businesses = await bulkApproveBusinessesService(userId, data.ids);
    return void res.status(200).json({ message: "Businesses approved.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const rejectBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = moderationReasonValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await rejectBusinessService(userId, id, data.reason);
    return void res.status(200).json({ message: "Business rejected.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const suspendBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = moderationReasonValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await suspendBusinessService(userId, id, data.reason);
    return void res.status(200).json({ message: "Business suspended.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const reactivateBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await reactivateBusinessService(userId, id);
    return void res.status(200).json({ message: "Business reactivated.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const removeBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = moderationReasonValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await removeBusinessService(userId, id, data.reason);
    return void res.status(200).json({ message: "Business removed.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const verifyBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await verifyBusinessService(userId, id);
    return void res.status(200).json({ message: "Business verified.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const unverifyBusiness: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const business = await unverifyBusinessService(userId, id);
    return void res.status(200).json({ message: "Verification removed.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

export const transferOwnership: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = transferBusinessValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const business = await transferBusinessOwnershipService(userId, id, data.newOwnerId);
    return void res.status(200).json({ message: "Ownership transferred.", business });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   CATEGORIES
   ========================================================= */

export const listCategories: RequestHandler = async (req, res) => {
  try {
    const categories = await listBusinessCategoriesService();
    return void res.status(200).json({ message: "Categories fetched.", categories });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCategoryTree: RequestHandler = async (req, res) => {
  try {
    const categories = await getBusinessCategoryTreeService();
    return void res.status(200).json({ message: "Categories fetched.", categories });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCategoryBySlug: RequestHandler = async (req, res) => {
  try {
    const slug = slugParam(req, "slug");
    const category = await getBusinessCategoryBySlugService(slug);
    return void res.status(200).json({ message: "Category fetched.", category });
  } catch (err) {
    return sendError(res, err);
  }
};

export const suggestCategory: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = suggestCategoryValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const category = await suggestBusinessCategoryService(userId, data.name, data.note);
    return void res.status(201).json({ message: "Suggestion submitted.", category });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMySuggestions: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const categories = await listMyCategorySuggestionsService(userId);
    return void res.status(200).json({ message: "Suggestions fetched.", categories });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listPendingSuggestions: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const categories = await listPendingCategorySuggestionsService(userId);
    return void res.status(200).json({ message: "Suggestions fetched.", categories });
  } catch (err) {
    return sendError(res, err);
  }
};

export const approveSuggestion: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const category = await approveCategorySuggestionService(userId, id);
    return void res.status(200).json({ message: "Category approved.", category });
  } catch (err) {
    return sendError(res, err);
  }
};

export const rejectSuggestion: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = moderationReasonValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const category = await rejectCategorySuggestionService(userId, id, data.reason);
    return void res.status(200).json({ message: "Category rejected.", category });
  } catch (err) {
    return sendError(res, err);
  }
};

export const createCategory: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = createCategoryValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const category = await createBusinessCategoryService(userId, data);
    return void res.status(201).json({ message: "Category created.", category });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateCategory: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = updateCategoryValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const category = await updateBusinessCategoryService(userId, id, data);
    return void res.status(200).json({ message: "Category updated.", category });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   PRODUCTS
   ========================================================= */

export const searchProducts: RequestHandler = async (req, res) => {
  try {
    const parsed = searchProductsValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const products = await searchProductsService(data);
    return void res.status(200).json({ message: "Products fetched.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getProduct: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    const product = await getProductByIdService(id);
    return void res.status(200).json({ message: "Product fetched.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getProductBySlug: RequestHandler = async (req, res) => {
  try {
    const businessSlug = slugParam(req, "businessSlug");
    const productSlug = slugParam(req, "productSlug");
    const product = await getProductBySlugService(businessSlug, productSlug);
    return void res.status(200).json({ message: "Product fetched.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getRelatedProducts: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    const products = await listRelatedProductsService(id);
    return void res.status(200).json({ message: "Related products fetched.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordProductView: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    await recordProductViewService(id);
    return void res.status(200).json({ message: "View recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const createProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = createProductValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const product = await createProductService(userId, businessId, data);
    return void res.status(201).json({ message: "Product created.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const bulkCreateProducts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = bulkCreateProductsValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const products = await bulkCreateProductsService(userId, businessId, data.products);
    return void res.status(201).json({ message: "Products created.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMyProducts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = paginationValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const products = await listMyProductsService(userId, businessId, data);
    return void res.status(200).json({ message: "Products fetched.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getMyProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const product = await getMyProductService(userId, id);
    return void res.status(200).json({ message: "Product fetched.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = updateProductValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const product = await updateProductService(userId, id, data);
    return void res.status(200).json({ message: "Product updated.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updatePrice: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = updateProductPriceValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const product = await updateProductPriceService(userId, id, data.priceKes);
    return void res.status(200).json({ message: "Price updated.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const setStock: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = setProductStockValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const product = await setProductStockService(userId, id, data.stock);
    return void res.status(200).json({ message: "Stock updated.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const adjustStock: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = adjustProductStockValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const product = await adjustProductStockService(userId, id, data.delta);
    return void res.status(200).json({ message: "Stock adjusted.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const activateProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const product = await activateProductService(userId, id);
    return void res.status(200).json({ message: "Product activated.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deactivateProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const product = await deactivateProductService(userId, id);
    return void res.status(200).json({ message: "Product deactivated.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const bulkSetProductsActive: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = bulkSetProductsActiveValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const products = await bulkSetProductsActiveService(userId, businessId, data.ids, data.isActive);
    return void res.status(200).json({ message: "Products updated.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const bulkUpdatePrices: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = bulkUpdatePricesValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const updated = await bulkUpdatePricesService(userId, businessId, data.prices);
    return void res.status(200).json({ message: "Prices updated.", updated });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    await deleteProductService(userId, id);
    return void res.status(200).json({ message: "Product deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const restoreProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const product = await restoreProductService(userId, id);
    return void res.status(200).json({ message: "Product restored.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const duplicateProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const product = await duplicateProductService(userId, id);
    return void res.status(201).json({ message: "Product duplicated.", product });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getLowStock: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = lowStockQueryValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const products = await listLowStockProductsService(userId, businessId, data.threshold);
    return void res.status(200).json({ message: "Low stock products fetched.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getProductStats: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const stats = await getProductStatsService(userId, businessId);
    return void res.status(200).json({ message: "Stats fetched.", stats });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   PRODUCT IMAGES
   ========================================================= */

export const getProductImages: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const images = await getMyProductService(userId, id).then(() => listProductImagesService(id));
    return void res.status(200).json({ message: "Images fetched.", images });
  } catch (err) {
    return sendError(res, err);
  }
};

export const addProductImages: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = addProductImagesValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const images = await addProductImagesService(userId, id, data.urls);
    return void res.status(201).json({ message: "Images added.", images });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateProductImage: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const imageId = idParam(req, "imageId");
    const parsed = updateProductImageValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const image = await updateProductImageService(userId, imageId, data.url);
    return void res.status(200).json({ message: "Image updated.", image });
  } catch (err) {
    return sendError(res, err);
  }
};

export const setCoverImage: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const imageId = idParam(req, "imageId");
    await setCoverImageService(userId, imageId);
    return void res.status(200).json({ message: "Cover image set." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const reorderImages: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = reorderImagesValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    await reorderProductImagesService(userId, id, data.orderedIds);
    return void res.status(200).json({ message: "Images reordered." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteProductImage: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const imageId = idParam(req, "imageId");
    await deleteProductImageService(userId, imageId);
    return void res.status(200).json({ message: "Image deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteAllImages: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    await deleteAllProductImagesService(userId, id);
    return void res.status(200).json({ message: "Images deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   CAMPAIGNS
   ========================================================= */

export const quoteCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = quoteCampaignValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const quote = await quoteCampaignPriceService(data);
    return void res.status(200).json({ message: "Quote calculated.", quote });
  } catch (err) {
    return sendError(res, err);
  }
};

export const createCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = createCampaignValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await createCampaignService(userId, businessId, data);
    return void res.status(201).json({ message: "Campaign created.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listCampaigns: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = listCampaignsValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaigns = await listCampaignsService(userId, businessId, data.status, data);
    return void res.status(200).json({ message: "Campaigns fetched.", campaigns });
  } catch (err) {
    return sendError(res, err);
  }
};

export const adminListCampaigns: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = listCampaignsValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaigns = await adminListCampaignsService(userId, data.status, data);
    return void res.status(200).json({ message: "Campaigns fetched.", campaigns });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campaign = await getCampaignService(userId, id);
    return void res.status(200).json({ message: "Campaign fetched.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const updateCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = updateCampaignValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await updateCampaignDetailsService(userId, id, data);
    return void res.status(200).json({ message: "Campaign updated.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const rescheduleCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = rescheduleCampaignValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await rescheduleCampaignService(userId, id, data.startsAt, data.endsAt);
    return void res.status(200).json({ message: "Campaign rescheduled.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const changePlacement: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = changePlacementValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await changeCampaignPlacementService(userId, id, data.placement);
    return void res.status(200).json({ message: "Placement updated.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const changeScope: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = changeScopeValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await changeCampaignScopeService(userId, id, data.targetScope, data.campusIds);
    return void res.status(200).json({ message: "Scope updated.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampaignCampuses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campuses = await listCampaignCampusesService(userId, id);
    return void res.status(200).json({ message: "Campuses fetched.", campuses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const setCampaignCampuses: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = setCampusesValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await setCampaignCampusesService(userId, id, data.campusIds);
    return void res.status(200).json({ message: "Campuses updated.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const addCampaignCampus: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campusId = idParam(req, "campusId");
    const campaign = await addCampaignCampusService(userId, id, campusId);
    return void res.status(200).json({ message: "Campus added.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const removeCampaignCampus: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campusId = idParam(req, "campusId");
    const campaign = await removeCampaignCampusService(userId, id, campusId);
    return void res.status(200).json({ message: "Campus removed.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampaignProducts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const products = await listCampaignProductsService(userId, id);
    return void res.status(200).json({ message: "Products fetched.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const setCampaignProducts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = setCampaignProductsValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    await setCampaignProductsService(userId, id, data.productIds);
    return void res.status(200).json({ message: "Products updated." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const addCampaignProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const productId = idParam(req, "productId");
    await addCampaignProductService(userId, id, productId);
    return void res.status(200).json({ message: "Product added." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const removeCampaignProduct: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const productId = idParam(req, "productId");
    await removeCampaignProductService(userId, id, productId);
    return void res.status(200).json({ message: "Product removed." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const submitCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campaign = await submitCampaignForPaymentService(userId, id);
    return void res.status(200).json({ message: "Campaign awaiting payment.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const revertCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campaign = await revertCampaignToDraftService(userId, id);
    return void res.status(200).json({ message: "Campaign back to draft.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const pauseCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campaign = await pauseCampaignService(userId, id);
    return void res.status(200).json({ message: "Campaign paused.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const resumeCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campaign = await resumeCampaignService(userId, id);
    return void res.status(200).json({ message: "Campaign resumed.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const cancelCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const campaign = await cancelCampaignService(userId, id);
    return void res.status(200).json({ message: "Campaign cancelled.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

export const deleteCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    await deleteDraftCampaignService(userId, id);
    return void res.status(200).json({ message: "Draft deleted." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const duplicateCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = rescheduleCampaignValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaign = await duplicateCampaignService(userId, id, data.startsAt, data.endsAt);
    return void res.status(201).json({ message: "Campaign duplicated.", campaign });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   AD SERVING & TRACKING
   ========================================================= */

export const getPlacements: RequestHandler = async (req, res) => {
  try {
    const parsed = placementsQueryValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const placements = await getActivePlacementsService(data);
    return void res.status(200).json({ message: "Placements fetched.", placements });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordImpressions: RequestHandler = async (req, res) => {
  try {
    const parsed = recordImpressionsValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    await recordImpressionsService(data.campaignIds);
    return void res.status(200).json({ message: "Impressions recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordClick: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    await recordClickService(id);
    return void res.status(200).json({ message: "Click recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

export const recordCall: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    await recordCallService(id);
    return void res.status(200).json({ message: "Call recorded." });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   PAYMENTS
   ========================================================= */

export const initiatePayment: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = initiatePaymentValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const payment = await initiateCampaignPaymentService(userId, id, data.method, data.phone);
    return void res.status(201).json({ message: "Payment started.", payment });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampaignPayments: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const payments = await listCampaignPaymentsService(userId, id);
    return void res.status(200).json({ message: "Payments fetched.", payments });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getBusinessPayments: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const payments = await listBusinessPaymentsService(userId, businessId);
    return void res.status(200).json({ message: "Payments fetched.", payments });
  } catch (err) {
    return sendError(res, err);
  }
};

export const listHeldPayments: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const payments = await listHeldPaymentsService(userId);
    return void res.status(200).json({ message: "Held payments fetched.", payments });
  } catch (err) {
    return sendError(res, err);
  }
};

export const refundPayment: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = refundPaymentValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const payment = await recordCampaignRefundService(userId, id, data.reason);
    return void res.status(200).json({ message: "Refund recorded.", payment });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   ANALYTICS
   ========================================================= */

export const getDashboard: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const dashboard = await getBusinessDashboardService(userId, businessId);
    return void res.status(200).json({ message: "Dashboard fetched.", dashboard });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampaignPerformance: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const performance = await getCampaignPerformanceService(userId, id);
    return void res.status(200).json({ message: "Performance fetched.", performance });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampaignTotals: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const totals = await getCampaignTotalsService(userId, businessId);
    return void res.status(200).json({ message: "Totals fetched.", totals });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getBusinessSpend: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const spend = await getBusinessSpendService(userId, businessId);
    return void res.status(200).json({ message: "Spend fetched.", spend });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getTopProducts: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const products = await getTopViewedProductsService(userId, businessId);
    return void res.status(200).json({ message: "Top products fetched.", products });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getEndingSoon: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businessId = idParam(req, "businessId");
    const parsed = endingSoonValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const campaigns = await getCampaignsEndingSoonService(userId, businessId, data.days);
    return void res.status(200).json({ message: "Campaigns fetched.", campaigns });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getAdRevenue: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const parsed = dateRangeValidator.safeParse(req.query);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const revenue = await getAdRevenueService(userId, data.from, data.to);
    return void res.status(200).json({ message: "Revenue fetched.", revenue });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getRevenueByPlacement: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const revenue = await getRevenueByPlacementService(userId);
    return void res.status(200).json({ message: "Revenue fetched.", revenue });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getTopSpenders: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const businesses = await getTopSpendingBusinessesService(userId);
    return void res.status(200).json({ message: "Top spenders fetched.", businesses });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getCampusReach: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const reach = await getCampusCampaignReachService(userId);
    return void res.status(200).json({ message: "Reach fetched.", reach });
  } catch (err) {
    return sendError(res, err);
  }
};

/* =========================================================
   PAYMENT CALLBACK (no session — protected by a secret in the URL)
   ========================================================= */

// Route: POST /payments/callback/:secret
// TODO: map your provider's payload to { providerRef, paidAmountKes } before validating.
export const paymentCallback: RequestHandler = async (req, res) => {
  try {
    if (!isCallbackSecret(req.params.secret)) {
      return void res.status(401).json({ error: "Unauthorized." });
    }

    const parsed = confirmPaymentValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const { providerRef, paidAmountKes } = parsed.data;
    await confirmCampaignPaymentService(providerRef, paidAmountKes);

    return void res.status(200).json({ message: "Callback processed." });
  } catch (err) {
    return sendError(res, err);
  }
};

import { attachProviderRefService, markPaymentFailedService } from "./business.service";

export const adminAttachProviderRef: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    // admin-only guard is enforced by requireRole("admin") on the route
    const id = idParam(req, "id"); // paymentId
    const parsed = attachProviderRefValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const payment = await attachProviderRefService(id, data.providerRef);
    return void res.status(200).json({ message: "Provider ref attached.", payment });
  } catch (err) {
    return sendError(res, err);
  }
};

export const adminMarkPaymentFailed: RequestHandler = async (req, res) => {
  try {
    const parsed = attachProviderRefValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });
    const { data } = parsed;

    const payment = await markPaymentFailedService(data.providerRef);
    return void res.status(200).json({ message: "Payment marked failed.", payment });
  } catch (err) {
    return sendError(res, err);
  }
};

export const setPaymentStatus: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = adminPaymentStatusValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const payment = await adminSetPaymentStatusService(userId, id, parsed.data.status, parsed.data.reason);
    return void res.status(200).json({ message: "Payment status updated.", payment });
  } catch (err) {
    return sendError(res, err);
  }
};

export const activateCampaign: RequestHandler = async (req, res) => {
  try {
    const userId = getUserId(req);
    const id = idParam(req, "id");
    const parsed = moderationReasonValidator.safeParse(req.body);
    if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues });

    const payment = await adminActivateCampaignService(userId, id, parsed.data.reason);
    return void res.status(200).json({ message: "Campaign activated.", payment });
  } catch (err) {
    return sendError(res, err);
  }
};

export const getPublicCampaign: RequestHandler = async (req, res) => {
  try {
    const id = idParam(req, "id");
    const campaign = await getPublicCampaignByIdService(id);

    // strip the internal-only fields before responding
    const { status: _bs, deletedAt: _bd, ...publicBusiness } = campaign.business;
    const safe = { ...campaign, business: publicBusiness };

    return void res.status(200).json({ message: "Campaign fetched.", campaign: safe });
  } catch (err) {
    return sendError(res, err);
  }
};