// src/modules/services/services.route.ts

import { Router } from "express";

import { adminAuth, anyAuthenticatedUser } from "../../middlewares/auth.middleware";

import {
  // ===== SERVICE PROVIDERS — create =====
  createServiceProvider,

  // ===== SERVICE PROVIDERS — public reads =====
  listPublicServiceProviders,
  searchServiceProviders,
  getFeaturedServiceProviders,
  getLatestServiceProviders,
  getServiceProvidersByCampus,
  getServiceProvidersByCategory,
  getPublicServiceProviderBySlug,
  getPublicServiceProviderById,

  // ===== SERVICE PROVIDERS — owner reads =====
  getMyServiceProviders,
  getServiceProviderDetails,

  // ===== SERVICE PROVIDERS — admin reads =====
  listServiceProviders,
  getPendingServiceProviders,
  getServiceProviderStats,

  // ===== SERVICE PROVIDERS — update / status =====
  updateServiceProvider,
  changeServiceProviderStatus,
  submitServiceProviderForReview,
  unpublishServiceProvider,
  approveServiceProvider,
  rejectServiceProvider,
  suspendServiceProvider,
  reinstateServiceProvider,
  approveServiceProvidersBulk,

  // ===== SERVICE PROVIDERS — verification =====
  verifyServiceProvider,
  unverifyServiceProvider,

  // ===== SERVICE PROVIDERS — exists =====
  checkServiceProviderExists,

  // ===== SERVICE PROVIDERS — delete / restore =====
  deleteServiceProvider,
  restoreServiceProvider,

  // ===== SERVICES — create =====
  createService,

  // ===== SERVICES — public reads =====
  listPublicServices,
  searchServices,
  getLatestServices,
  getTopRatedServices,
  getServicesByCampus,
  getServicesByCategory,
  getServicesByProvider,
  getRelatedServices,
  getPublicServiceById,

  // ===== SERVICES — owner reads =====
  getMyServices,
  getServiceDetails,

  // ===== SERVICES — admin reads =====
  listServices,
  getPendingServices,
  getServiceStats,
  getPendingServiceCounts,

  // ===== SERVICES — filters / aggregates =====
  getServicePriceRange,
  getServiceCategoryCounts,

  // ===== SERVICES — update =====
  updateService,
  updateServicePrice,
  setServiceAvailability,

  // ===== SERVICES — status =====
  changeServiceStatus,
  submitServiceForReview,
  unpublishService,
  approveService,
  rejectService,
  suspendService,
  reinstateService,
  approveServicesBulk,

  // ===== SERVICES — images =====
  getServiceImages,
  addServiceImages,
  removeServiceImage,
  setServiceCoverImage,
  reorderServiceImages,

  // ===== SERVICES — exists =====
  checkServiceExists,

  // ===== SERVICES — delete / restore =====
  deleteService,
  restoreService,
  permanentlyDeleteService,

  // ===== SERVICES — owner stats =====
  getMyServiceStats,
} from "./services.controller";

const servicesRouter = Router();

/*
 * ORDER MATTERS.
 * Fixed paths (/providers/search, /providers/featured, /providers/latest,
 * /providers/campus/..., /providers/category/..., /providers/slug/...,
 * /providers/mine, /providers/pending, /providers/stats,
 * /providers/approve-bulk, /providers/:id/manage, /providers/:id/exists,
 * /providers/:id/services, and services /search, /latest, /top-rated,
 * /price-range, /category-counts, /mine, /mine/stats, /admin/...,
 * /pending/..., /campus/..., /category/..., /:id/related, /:id/images,
 * /:id/manage, /:id/exists, /:id/permanent, /:id/restore, /:id/approve,
 * /:id/reject, /:id/suspend, /:id/reinstate, /:id/submit, /:id/unpublish,
 * /:id/status, /:id/price, /:id/availability)
 * MUST be registered BEFORE the plain "/:id" routes, otherwise Express
 * treats literal segments as ids.
 *
 * Access levels:
 *   (public)                no auth
 *   anyAuthenticatedUser    any logged-in user (the controller reads the
 *                           actor from req.user, so ownership is enforced
 *                           inside the service layer)
 *   adminAuth               administrators only
 *
 * All request validation and HTTP status mapping happens inside the
 * controller. This file is purely wiring.
 */

/* =========================================================
   SERVICE PROVIDERS — CREATE            (any logged-in user)
   =========================================================
   POST /api/services/providers
   ========================================================= */

servicesRouter.post("/providers", anyAuthenticatedUser, createServiceProvider);

/* =========================================================
   SERVICE PROVIDERS — PUBLIC READS        (no auth)
   =========================================================
   Fixed paths first, dynamic "/providers/:id" registered last.
   ========================================================= */

servicesRouter.get("/providers", listPublicServiceProviders);
servicesRouter.get("/providers/search", searchServiceProviders);
servicesRouter.get("/providers/featured", getFeaturedServiceProviders);
servicesRouter.get("/providers/latest", getLatestServiceProviders);
servicesRouter.get("/providers/campus/:campusId", getServiceProvidersByCampus);
servicesRouter.get("/providers/category/:categoryId", getServiceProvidersByCategory);
servicesRouter.get("/providers/slug/:slug", getPublicServiceProviderBySlug);

/* =========================================================
   SERVICE PROVIDERS — OWNER READS        (any logged-in user)
   =========================================================
   GET /api/services/providers/mine
   ========================================================= */

servicesRouter.get("/providers/mine", anyAuthenticatedUser, getMyServiceProviders);

/* =========================================================
   SERVICE PROVIDERS — ADMIN READS          (admin only)
   =========================================================
   GET /api/services/providers/admin
   GET /api/services/providers/pending
   GET /api/services/providers/stats
   ========================================================= */

servicesRouter.get("/providers/admin", adminAuth, listServiceProviders);
servicesRouter.get("/providers/pending", adminAuth, getPendingServiceProviders);
servicesRouter.get("/providers/stats", adminAuth, getServiceProviderStats);

/* =========================================================
   SERVICE PROVIDERS — BULK APPROVE         (admin only)
   =========================================================
   POST /api/services/providers/approve-bulk
   ========================================================= */

servicesRouter.post("/providers/approve-bulk", adminAuth, approveServiceProvidersBulk);

/* =========================================================
   SERVICE PROVIDERS — UPDATE / STATUS    (any logged-in user)
   =========================================================
   Owner transitions are enforced by the service layer.
   Admin-only moderation uses adminAuth below.
   ========================================================= */

servicesRouter.patch("/providers/:id", anyAuthenticatedUser, updateServiceProvider);
servicesRouter.patch("/providers/:id/status", anyAuthenticatedUser, changeServiceProviderStatus);
servicesRouter.post("/providers/:id/submit", anyAuthenticatedUser, submitServiceProviderForReview);
servicesRouter.post("/providers/:id/unpublish", anyAuthenticatedUser, unpublishServiceProvider);

servicesRouter.post("/providers/:id/approve", adminAuth, approveServiceProvider);
servicesRouter.post("/providers/:id/reject", adminAuth, rejectServiceProvider);
servicesRouter.post("/providers/:id/suspend", adminAuth, suspendServiceProvider);
servicesRouter.post("/providers/:id/reinstate", adminAuth, reinstateServiceProvider);

/* =========================================================
   SERVICE PROVIDERS — VERIFICATION          (admin only)
   ========================================================= */

servicesRouter.post("/providers/:id/verify", adminAuth, verifyServiceProvider);
servicesRouter.post("/providers/:id/unverify", adminAuth, unverifyServiceProvider);

/* =========================================================
   SERVICE PROVIDERS — EXISTENCE            (no auth)
   ========================================================= */

servicesRouter.get("/providers/:id/exists", checkServiceProviderExists);

/* =========================================================
   SERVICE PROVIDERS — OWNER / ADMIN DETAIL (any logged-in user)
   =========================================================
   Must be registered BEFORE the public "/providers/:id" route.
   ========================================================= */

servicesRouter.get("/providers/:id/manage", anyAuthenticatedUser, getServiceProviderDetails);

/* =========================================================
   SERVICE PROVIDERS — DELETE / RESTORE
   =========================================================
   DELETE /api/services/providers/:id            (owner or admin)
   POST   /api/services/providers/:id/restore     (admin only)
   ========================================================= */

servicesRouter.delete("/providers/:id", anyAuthenticatedUser, deleteServiceProvider);
servicesRouter.post("/providers/:id/restore", adminAuth, restoreServiceProvider);

/* =========================================================
   SERVICE PROVIDERS — PUBLIC DETAIL BY ID   (no auth)
   =========================================================
   Dynamic route — registered AFTER every fixed "/providers/*" path.
   ========================================================= */

servicesRouter.get("/providers/:id", getPublicServiceProviderById);

/* =========================================================
   SERVICES — CREATE                      (any logged-in user)
   =========================================================
   POST /api/services
   The controller extracts `images` from the body.
   ========================================================= */

servicesRouter.post("/", anyAuthenticatedUser, createService);

/* =========================================================
   SERVICES — PUBLIC READS                 (no auth)
   =========================================================
   Fixed paths first.
   ========================================================= */

servicesRouter.get("/", listPublicServices);
servicesRouter.get("/search", searchServices);
servicesRouter.get("/latest", getLatestServices);
servicesRouter.get("/top-rated", getTopRatedServices);
servicesRouter.get("/price-range", getServicePriceRange);
servicesRouter.get("/category-counts", getServiceCategoryCounts);
servicesRouter.get("/campus/:campusId", getServicesByCampus);
servicesRouter.get("/category/:categoryId", getServicesByCategory);
servicesRouter.get("/providers/:id/services", getServicesByProvider);
servicesRouter.get("/:id/related", getRelatedServices);

/* =========================================================
   SERVICES — OWNER READS                 (any logged-in user)
   ========================================================= */

servicesRouter.get("/mine", anyAuthenticatedUser, getMyServices);
servicesRouter.get("/mine/stats", anyAuthenticatedUser, getMyServiceStats);

/* =========================================================
   SERVICES — ADMIN READS                   (admin only)
   ========================================================= */

servicesRouter.get("/admin/all", adminAuth, listServices);
servicesRouter.get("/admin/pending", adminAuth, getPendingServices);
servicesRouter.get("/admin/stats", adminAuth, getServiceStats);
servicesRouter.get("/admin/pending/count", adminAuth, getPendingServiceCounts);

/* =========================================================
   SERVICES — BULK APPROVE                  (admin only)
   =========================================================
   POST /api/services/admin/approve-bulk
   ========================================================= */

servicesRouter.post("/admin/approve-bulk", adminAuth, approveServicesBulk);

/* =========================================================
   SERVICES — UPDATE                       (any logged-in user)
   ========================================================= */

servicesRouter.patch("/:id", anyAuthenticatedUser, updateService);
servicesRouter.patch("/:id/price", anyAuthenticatedUser, updateServicePrice);
servicesRouter.patch("/:id/availability", anyAuthenticatedUser, setServiceAvailability);

/* =========================================================
   SERVICES — STATUS / MODERATION          (any logged-in user)
   =========================================================
   Owner transitions are enforced by the service layer.
   Admin-only moderation uses adminAuth below.
   ========================================================= */

servicesRouter.patch("/:id/status", anyAuthenticatedUser, changeServiceStatus);
servicesRouter.post("/:id/submit", anyAuthenticatedUser, submitServiceForReview);
servicesRouter.post("/:id/unpublish", anyAuthenticatedUser, unpublishService);

servicesRouter.post("/admin/:id/approve", adminAuth, approveService);
servicesRouter.post("/admin/:id/reject", adminAuth, rejectService);
servicesRouter.post("/admin/:id/suspend", adminAuth, suspendService);
servicesRouter.post("/admin/:id/reinstate", adminAuth, reinstateService);

/* =========================================================
   SERVICES — IMAGES                       (any logged-in user)
   =========================================================
   Fixed sub-paths (/images, /images/reorder) BEFORE the
   dynamic /images/:imageId routes.
   ========================================================= */

servicesRouter.get("/:id/images", getServiceImages);
servicesRouter.post("/:id/images", anyAuthenticatedUser, addServiceImages);
servicesRouter.patch("/:id/images/reorder", anyAuthenticatedUser, reorderServiceImages);
servicesRouter.patch("/:id/images/:imageId/cover", anyAuthenticatedUser, setServiceCoverImage);
servicesRouter.delete("/:id/images/:imageId", anyAuthenticatedUser, removeServiceImage);

/* =========================================================
   SERVICES — EXISTENCE                    (no auth)
   ========================================================= */

servicesRouter.get("/:id/exists", checkServiceExists);

/* =========================================================
   SERVICES — OWNER / ADMIN DETAIL          (any logged-in user)
   ========================================================= */

servicesRouter.get("/:id/manage", anyAuthenticatedUser, getServiceDetails);

/* =========================================================
   SERVICES — DELETE / RESTORE / PERMANENT
   =========================================================
   DELETE /api/services/:id                     (owner or admin)
   POST   /api/services/admin/:id/restore        (admin only)
   DELETE /api/services/admin/:id/permanent      (admin only)
   ========================================================= */

servicesRouter.delete("/:id", anyAuthenticatedUser, deleteService);
servicesRouter.post("/admin/:id/restore", adminAuth, restoreService);
servicesRouter.delete("/admin/:id/permanent", adminAuth, permanentlyDeleteService);

/* =========================================================
   SERVICES — PUBLIC DETAIL BY ID          (no auth)
   =========================================================
   Dynamic route — registered AFTER every fixed /services/*
   path AND after the "/:id/*" sub-routes above, otherwise
   Express matches "/search", "/latest", "/mine", etc. as :id.
   ========================================================= */

servicesRouter.get("/:id", getPublicServiceById);

export default servicesRouter;