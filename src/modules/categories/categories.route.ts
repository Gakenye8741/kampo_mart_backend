import { Router } from "express";


import {
    createCategory,
    getCategoryById,
    getActiveCategoryById,
    getCategoryWithRelationsById,
    getActiveCategoryWithRelationsById,
    getCategoryBySlug,
    getActiveCategoryBySlug,
    getCategoryWithRelationsBySlug,
    getActiveCategoryWithRelationsBySlug,
    getCategoryByName,
    listCategories,
    getActiveCategories,
    getInactiveCategories,
    searchCategories,
    getCategoriesByType,
    getRootCategories,
    getChildCategories,
    getCategoryTree,
    getAdminCategoryTree,
    getCategoryBreadcrumb,
    getCategoryDescendantIds,
    getCategoryAndDescendantIds,
    updateCategory,
    moveCategory,
    reorderCategories,
    activateCategory,
    deactivateCategory,
    updateCategoryStatus,
    deleteCategory,
    checkCategoryExists,
    checkCategorySlug,
    getCategoryUsage,
    getCategoryStats,
    getCategoryCount,
    getActiveCategoryCount,
    getInactiveCategoryCount,
    getRootCategoryCount,
    getCategoryTypes,
} from "./categories.controller";
import { adminAuth } from "../../middlewares/auth.middleware";

const categoryRouter = Router();

/**
 * ROUTE ORDER MATTERS.
 *
 * Static paths (/active, /tree, /stats, ...) are declared
 * BEFORE the dynamic "/:id" paths. Otherwise Express would
 * treat words like "tree" or "stats" as category IDs.
 *
 * Mounted in app as:
 *   app.use("/api/categories", categoryRouter);
 */

/* =========================================================
   PUBLIC ROUTES  (no authentication)
   Only ACTIVE categories are ever returned here.
========================================================= */

/* ---- Active category directory ---- */

// GET /api/categories/active
categoryRouter.get("/active", getActiveCategories);

// GET /api/categories/active/slug/:slug
categoryRouter.get("/active/slug/:slug", getActiveCategoryBySlug);

// GET /api/categories/active/slug/:slug/details
categoryRouter.get(
    "/active/slug/:slug/details",
    getActiveCategoryWithRelationsBySlug
);

// GET /api/categories/active/:id
categoryRouter.get("/active/:id", getActiveCategoryById);

// GET /api/categories/active/:id/details
categoryRouter.get(
    "/active/:id/details",
    getActiveCategoryWithRelationsById
);

/* ---- Discovery ---- */

// GET /api/categories/search?search=phones&type=marketplace
categoryRouter.get("/search", searchCategories);

// GET /api/categories/tree?type=marketplace
categoryRouter.get("/tree", getCategoryTree);

// GET /api/categories/roots?type=marketplace
categoryRouter.get("/roots", getRootCategories);

// GET /api/categories/types
categoryRouter.get("/types", getCategoryTypes);

// GET /api/categories/type/:type
categoryRouter.get("/type/:type", getCategoriesByType);

/* =========================================================
   ADMIN ROUTES — STATIC PATHS
   (can see inactive categories and platform statistics)
========================================================= */

/* ---- Statistics & counts ---- */

// GET /api/categories/stats
categoryRouter.get("/stats", adminAuth, getCategoryStats);

// GET /api/categories/count
categoryRouter.get("/count", adminAuth, getCategoryCount);

// GET /api/categories/count/active
categoryRouter.get("/count/active", adminAuth, getActiveCategoryCount);

// GET /api/categories/count/inactive
categoryRouter.get("/count/inactive", adminAuth, getInactiveCategoryCount);

// GET /api/categories/count/roots
categoryRouter.get("/count/roots", adminAuth, getRootCategoryCount);

/* ---- Admin lists & tree ---- */

// GET /api/categories/inactive
categoryRouter.get("/inactive", adminAuth, getInactiveCategories);

// GET /api/categories/admin/tree?includeInactive=true
categoryRouter.get("/admin/tree", adminAuth, getAdminCategoryTree);

/* ---- Lookups that include inactive categories ---- */

// GET /api/categories/check-slug/:slug
categoryRouter.get("/check-slug/:slug", adminAuth, checkCategorySlug);

// GET /api/categories/name/:name?type=marketplace
categoryRouter.get("/name/:name", adminAuth, getCategoryByName);

// GET /api/categories/slug/:slug/details
categoryRouter.get(
    "/slug/:slug/details",
    adminAuth,
    getCategoryWithRelationsBySlug
);

// GET /api/categories/slug/:slug
categoryRouter.get("/slug/:slug", adminAuth, getCategoryBySlug);

/* ---- Create & bulk operations ---- */

// POST /api/categories
categoryRouter.post("/", adminAuth, createCategory);

// PATCH /api/categories/reorder   (must stay above "/:id")
categoryRouter.patch("/reorder", adminAuth, reorderCategories);

// GET /api/categories   (includes inactive categories)
categoryRouter.get("/", adminAuth, listCategories);

/* =========================================================
   PUBLIC ROUTES — DYNAMIC PATHS
   Declared after all static paths.
========================================================= */

// GET /api/categories/:id/children   (active children only)
categoryRouter.get("/:id/children", getChildCategories);

// GET /api/categories/:id/breadcrumb
categoryRouter.get("/:id/breadcrumb", getCategoryBreadcrumb);

/* =========================================================
   ADMIN ROUTES — DYNAMIC PATHS
========================================================= */

/* ---- Read ---- */

// GET /api/categories/:id/details?activeOnly=true
categoryRouter.get("/:id/details", adminAuth, getCategoryWithRelationsById);

// GET /api/categories/:id/exists
categoryRouter.get("/:id/exists", adminAuth, checkCategoryExists);

// GET /api/categories/:id/usage
categoryRouter.get("/:id/usage", adminAuth, getCategoryUsage);

// GET /api/categories/:id/descendants
categoryRouter.get("/:id/descendants", adminAuth, getCategoryDescendantIds);

// GET /api/categories/:id/family
categoryRouter.get("/:id/family", adminAuth, getCategoryAndDescendantIds);

// GET /api/categories/:id
categoryRouter.get("/:id", adminAuth, getCategoryById);

/* ---- Update ---- */

// PATCH /api/categories/:id/move
categoryRouter.patch("/:id/move", adminAuth, moveCategory);

// PATCH /api/categories/:id/activate
categoryRouter.patch("/:id/activate", adminAuth, activateCategory);

// PATCH /api/categories/:id/deactivate
categoryRouter.patch("/:id/deactivate", adminAuth, deactivateCategory);

// PATCH /api/categories/:id/status
categoryRouter.patch("/:id/status", adminAuth, updateCategoryStatus);

// PATCH /api/categories/:id
categoryRouter.patch("/:id", adminAuth, updateCategory);

/* ---- Delete ---- */

// DELETE /api/categories/:id
categoryRouter.delete("/:id", adminAuth, deleteCategory);

export default categoryRouter;