// src/routes/business.routes.ts
import { Router } from "express";
import {
  searchBusinesses,
  getBusinessBySlug,
  countByCategory,
  countByCampus,
  getSimilarBusinesses,
  getBusinessContacts,
  getWhatsAppLink,
  recordBusinessView,
  listCategories,
  getCategoryTree,
  getCategoryBySlug,
  searchProducts,
  getProductBySlug,
  getProduct,
  getRelatedProducts,
  recordProductView,
  getPlacements,
  recordImpressions,
  recordClick,
  recordCall,
  paymentCallback,
  createBusiness,
  getMyBusinesses,
  getMyDeletedBusinesses,
  getMyBusiness,
  getCompleteness,
  updateBusiness,
  updateContacts,
  changeCategory,
  makeCountrywide,
  moveToCampus,
  restoreBusiness,
  resubmitBusiness,
  deleteBusiness,
  suggestCategory,
  getMySuggestions,
  createProduct,
  bulkCreateProducts,
  getMyProducts,
  getLowStock,
  getProductStats,
  bulkSetProductsActive,
  bulkUpdatePrices,
  getMyProduct,
  updateProduct,
  updatePrice,
  setStock,
  adjustStock,
  activateProduct,
  deactivateProduct,
  restoreProduct,
  duplicateProduct,
  deleteProduct,
  getProductImages,
  addProductImages,
  reorderImages,
  deleteAllImages,
  updateProductImage,
  setCoverImage,
  deleteProductImage,
  quoteCampaign,
  createCampaign,
  listCampaigns,
  getEndingSoon,
  getCampaign,
  updateCampaign,
  deleteCampaign,
  rescheduleCampaign,
  changePlacement,
  changeScope,
  getCampaignCampuses,
  setCampaignCampuses,
  addCampaignCampus,
  removeCampaignCampus,
  getCampaignProducts,
  setCampaignProducts,
  addCampaignProduct,
  removeCampaignProduct,
  submitCampaign,
  revertCampaign,
  pauseCampaign,
  resumeCampaign,
  cancelCampaign,
  duplicateCampaign,
  initiatePayment,
  getCampaignPayments,
  getBusinessPayments,
  getDashboard,
  getCampaignTotals,
  getBusinessSpend,
  getTopProducts,
  getCampaignPerformance,
  adminListBusinesses,
  listPendingBusinesses,
  listDeletedBusinesses,
  getStatusCounts,
  bulkApprove,
  getAuditTrail,
  approveBusiness,
  rejectBusiness,
  suspendBusiness,
  reactivateBusiness,
  removeBusiness,
  verifyBusiness,
  unverifyBusiness,
  transferOwnership,
  listPendingSuggestions,
  approveSuggestion,
  rejectSuggestion,
  createCategory,
  updateCategory,
  adminListCampaigns,
  listHeldPayments,
  refundPayment,
  getAdRevenue,
  getRevenueByPlacement,
  getTopSpenders,
  getCampusReach,
  setPaymentStatus,
  activateCampaign,
  // NEW — public campaign detail (added)
  getPublicCampaign,
  adminAttachProviderRef,
  adminMarkPaymentFailed,
} from "./business.controller";
import { requireAuth, requireRole } from "../../middlewares/auth.middleware";

const businessRouter = Router();

/* =========================================================
   PUBLIC  (no session required)
   ========================================================= */

// Businesses
businessRouter.get("/", searchBusinesses);
businessRouter.get("/slug/:slug", getBusinessBySlug);
businessRouter.get("/stats/categories", countByCategory);
businessRouter.get("/stats/campuses", countByCampus);
businessRouter.get("/:id/similar", getSimilarBusinesses);
businessRouter.get("/:id/contacts", getBusinessContacts);
businessRouter.get("/:id/whatsapp", getWhatsAppLink);
businessRouter.post("/:id/view", recordBusinessView);

// Categories
businessRouter.get("/categories", listCategories);
businessRouter.get("/categories/tree", getCategoryTree);
businessRouter.get("/categories/slug/:slug", getCategoryBySlug);

// Products
businessRouter.get("/products", searchProducts);
businessRouter.get("/products/slug/:businessSlug/:productSlug", getProductBySlug);
businessRouter.get("/products/:id", getProduct);
businessRouter.get("/products/:id/related", getRelatedProducts);
businessRouter.post("/products/:id/view", recordProductView);

// Ads and tracking (rate-limit these)
businessRouter.get("/placements", getPlacements);
businessRouter.post("/placements/impressions", recordImpressions);
businessRouter.post("/campaigns/:id/click", recordClick);
businessRouter.post("/campaigns/:id/call", recordCall);

// PUBLIC campaign detail — added.
// ⚠️ Must be declared BEFORE the auth-required `/campaigns/:id`,
// otherwise Express matches "public" as an :id value.
// This endpoint returns only ACTIVE, non-expired campaigns and
// only public-safe fields (no payment data, no owner id).
businessRouter.get("/campaigns/public/:id", getPublicCampaign);

// Payment provider callback (protected by the secret)
businessRouter.post("/payments/callback/:secret", paymentCallback);

/* =========================================================
   AUTHENTICATED  (valid session required)
   ========================================================= */

// My businesses
businessRouter.post("/", requireAuth, createBusiness);
businessRouter.get("/mine", requireAuth, getMyBusinesses);
businessRouter.get("/mine/deleted", requireAuth, getMyDeletedBusinesses);
businessRouter.get("/mine/:id", requireAuth, getMyBusiness);
businessRouter.get("/:id/completeness", requireAuth, getCompleteness);
businessRouter.patch("/:id", requireAuth, updateBusiness);
businessRouter.patch("/:id/contacts", requireAuth, updateContacts);
businessRouter.patch("/:id/category", requireAuth, changeCategory);
businessRouter.post("/:id/countrywide", requireAuth, makeCountrywide);
businessRouter.post("/:id/campus", requireAuth, moveToCampus);
businessRouter.post("/:id/restore", requireAuth, restoreBusiness);
businessRouter.post("/:id/resubmit", requireAuth, resubmitBusiness);
businessRouter.delete("/:id", requireAuth, deleteBusiness);

// Category suggestions
businessRouter.post("/categories/suggestions", requireAuth, suggestCategory);
businessRouter.get("/categories/suggestions/mine", requireAuth, getMySuggestions);

// Products
businessRouter.post("/mine/:businessId/products", requireAuth, createProduct);
businessRouter.post("/mine/:businessId/products/bulk", requireAuth, bulkCreateProducts);
businessRouter.get("/mine/:businessId/products", requireAuth, getMyProducts);
businessRouter.get("/mine/:businessId/products/low-stock", requireAuth, getLowStock);
businessRouter.get("/mine/:businessId/products/stats", requireAuth, getProductStats);
businessRouter.patch("/mine/:businessId/products/active", requireAuth, bulkSetProductsActive);
businessRouter.patch("/mine/:businessId/products/prices", requireAuth, bulkUpdatePrices);
businessRouter.get("/products/:id/manage", requireAuth, getMyProduct);
businessRouter.patch("/products/:id", requireAuth, updateProduct);
businessRouter.patch("/products/:id/price", requireAuth, updatePrice);
businessRouter.patch("/products/:id/stock", requireAuth, setStock);
businessRouter.post("/products/:id/stock/adjust", requireAuth, adjustStock);
businessRouter.post("/products/:id/activate", requireAuth, activateProduct);
businessRouter.post("/products/:id/deactivate", requireAuth, deactivateProduct);
businessRouter.post("/products/:id/restore", requireAuth, restoreProduct);
businessRouter.post("/products/:id/duplicate", requireAuth, duplicateProduct);
businessRouter.delete("/products/:id", requireAuth, deleteProduct);

// Product images
businessRouter.get("/products/:id/images", requireAuth, getProductImages);
businessRouter.post("/products/:id/images", requireAuth, addProductImages);
businessRouter.put("/products/:id/images/order", requireAuth, reorderImages);
businessRouter.delete("/products/:id/images", requireAuth, deleteAllImages);
businessRouter.patch("/images/:imageId", requireAuth, updateProductImage);
businessRouter.post("/images/:imageId/cover", requireAuth, setCoverImage);
businessRouter.delete("/images/:imageId", requireAuth, deleteProductImage);

// Campaigns
businessRouter.post("/campaigns/quote", requireAuth, quoteCampaign);
businessRouter.post("/mine/:businessId/campaigns", requireAuth, createCampaign);
businessRouter.get("/mine/:businessId/campaigns", requireAuth, listCampaigns);
businessRouter.get("/mine/:businessId/campaigns/ending-soon", requireAuth, getEndingSoon);
businessRouter.get("/campaigns/:id", requireAuth, getCampaign);
businessRouter.patch("/campaigns/:id", requireAuth, updateCampaign);
businessRouter.delete("/campaigns/:id", requireAuth, deleteCampaign);
businessRouter.patch("/campaigns/:id/schedule", requireAuth, rescheduleCampaign);
businessRouter.patch("/campaigns/:id/placement", requireAuth, changePlacement);
businessRouter.patch("/campaigns/:id/scope", requireAuth, changeScope);
businessRouter.get("/campaigns/:id/campuses", requireAuth, getCampaignCampuses);
businessRouter.put("/campaigns/:id/campuses", requireAuth, setCampaignCampuses);
businessRouter.post("/campaigns/:id/campuses/:campusId", requireAuth, addCampaignCampus);
businessRouter.delete("/campaigns/:id/campuses/:campusId", requireAuth, removeCampaignCampus);
businessRouter.get("/campaigns/:id/products", requireAuth, getCampaignProducts);
businessRouter.put("/campaigns/:id/products", requireAuth, setCampaignProducts);
businessRouter.post("/campaigns/:id/products/:productId", requireAuth, addCampaignProduct);
businessRouter.delete("/campaigns/:id/products/:productId", requireAuth, removeCampaignProduct);
businessRouter.post("/campaigns/:id/submit", requireAuth, submitCampaign);
businessRouter.post("/campaigns/:id/revert", requireAuth, revertCampaign);
businessRouter.post("/campaigns/:id/pause", requireAuth, pauseCampaign);
businessRouter.post("/campaigns/:id/resume", requireAuth, resumeCampaign);
businessRouter.post("/campaigns/:id/cancel", requireAuth, cancelCampaign);
businessRouter.post("/campaigns/:id/duplicate", requireAuth, duplicateCampaign);

// Payments
businessRouter.post("/campaigns/:id/payments", requireAuth, initiatePayment);
businessRouter.get("/campaigns/:id/payments", requireAuth, getCampaignPayments);
businessRouter.get("/mine/:businessId/payments", requireAuth, getBusinessPayments);

// Analytics
businessRouter.get("/mine/:businessId/dashboard", requireAuth, getDashboard);
businessRouter.get("/mine/:businessId/analytics/totals", requireAuth, getCampaignTotals);
businessRouter.get("/mine/:businessId/analytics/spend", requireAuth, getBusinessSpend);
businessRouter.get("/mine/:businessId/analytics/top-products", requireAuth, getTopProducts);
businessRouter.get("/campaigns/:id/performance", requireAuth, getCampaignPerformance);

/* =========================================================
   ADMIN  (session + role = admin)
   ========================================================= */

// Businesses
businessRouter.get("/admin/businesses", requireAuth, requireRole("admin"), adminListBusinesses);
businessRouter.get("/admin/businesses/pending", requireAuth, requireRole("admin"), listPendingBusinesses);
businessRouter.get("/admin/businesses/deleted", requireAuth, requireRole("admin"), listDeletedBusinesses);
businessRouter.get("/admin/businesses/status-counts", requireAuth, requireRole("admin"), getStatusCounts);
businessRouter.post("/admin/businesses/bulk-approve", requireAuth, requireRole("admin"), bulkApprove);
businessRouter.get("/admin/businesses/:id/audit", requireAuth, requireRole("admin"), getAuditTrail);
businessRouter.post("/admin/businesses/:id/approve", requireAuth, requireRole("admin"), approveBusiness);
businessRouter.post("/admin/businesses/:id/reject", requireAuth, requireRole("admin"), rejectBusiness);
businessRouter.post("/admin/businesses/:id/suspend", requireAuth, requireRole("admin"), suspendBusiness);
businessRouter.post("/admin/businesses/:id/reactivate", requireAuth, requireRole("admin"), reactivateBusiness);
businessRouter.post("/admin/businesses/:id/remove", requireAuth, requireRole("admin"), removeBusiness);
businessRouter.post("/admin/businesses/:id/verify", requireAuth, requireRole("admin"), verifyBusiness);
businessRouter.post("/admin/businesses/:id/unverify", requireAuth, requireRole("admin"), unverifyBusiness);
businessRouter.post("/admin/businesses/:id/transfer", requireAuth, requireRole("admin"), transferOwnership);

// Categories
businessRouter.get("/admin/categories/suggestions", requireAuth, requireRole("admin"), listPendingSuggestions);
businessRouter.post("/admin/categories/suggestions/:id/approve", requireAuth, requireRole("admin"), approveSuggestion);
businessRouter.post("/admin/categories/suggestions/:id/reject", requireAuth, requireRole("admin"), rejectSuggestion);
businessRouter.post("/admin/categories", requireAuth, requireRole("admin"), createCategory);
businessRouter.patch("/admin/categories/:id", requireAuth, requireRole("admin"), updateCategory);

// Campaigns, payments and analytics
businessRouter.get("/admin/campaigns", requireAuth, requireRole("admin"), adminListCampaigns);
businessRouter.get("/admin/payments/held", requireAuth, requireRole("admin"), listHeldPayments);
businessRouter.post("/admin/payments/:id/refund", requireAuth, requireRole("admin"), refundPayment);
businessRouter.get("/admin/analytics/revenue", requireAuth, requireRole("admin"), getAdRevenue);
businessRouter.get("/admin/analytics/revenue-by-placement", requireAuth, requireRole("admin"), getRevenueByPlacement);
businessRouter.get("/admin/analytics/top-spenders", requireAuth, requireRole("admin"), getTopSpenders);
businessRouter.get("/admin/analytics/campus-reach", requireAuth, requireRole("admin"), getCampusReach);

// Admin payment/campaign overrides
businessRouter.post("/admin/payments/:id/attach-ref", requireAuth, requireRole("admin"), adminAttachProviderRef);
businessRouter.post("/admin/payments/mark-failed", requireAuth, requireRole("admin"), adminMarkPaymentFailed);
businessRouter.patch("/admin/payments/:id/status", requireAuth, requireRole("admin"), setPaymentStatus);
businessRouter.post("/admin/campaigns/:id/activate", requireAuth, requireRole("admin"), activateCampaign);

export default businessRouter;