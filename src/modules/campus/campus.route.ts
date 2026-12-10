
import { Router } from "express";

import {
    createCampus,
    getCampusById,
    getActiveCampusById,
    getCampusBySlug,
    getActiveCampusBySlug,
    getCampusByName,
    listCampuses,
    getActiveCampuses,
    getInactiveCampuses,
    searchCampuses,
    getCampusesByCounty,
    getCampusesByTown,
    updateCampus,
    activateCampus,
    deactivateCampus,
    updateCampusStatus,
    deleteCampus,
    checkCampusExists,
    checkCampusSlug,
    getCampusStats,
    getCampusCount,
    getActiveCampusCount,
    getInactiveCampusCount,
    getCampusCounties,
    getCampusTowns,
} from "./campus.controller";
import { adminAuth } from "../../middlewares/auth.middleware";



const campusRouter = Router();

/* =====================================================
   PUBLIC CAMPUS ROUTES
   No authentication required
===================================================== */

// Get all active campuses
campusRouter.get("/active", getActiveCampuses);

// Get an active campus by ID
campusRouter.get("/active/:id", getActiveCampusById);

// Get an active campus by slug
campusRouter.get("/active/slug/:slug", getActiveCampusBySlug);

// Search active campuses
campusRouter.get("/search", searchCampuses);

// Get available counties
campusRouter.get("/locations/counties", getCampusCounties);

// Get available towns
campusRouter.get("/locations/towns", getCampusTowns);

/* =====================================================
   ADMIN-ONLY CAMPUS ROUTES
   Authentication + Admin authorization required
===================================================== */

// Create a new campus
campusRouter.post("/", adminAuth, createCampus);

// Get all campuses, including inactive campuses
campusRouter.get("/", adminAuth, listCampuses);

// Get inactive campuses
campusRouter.get("/inactive", adminAuth, getInactiveCampuses);

// Get campus statistics
campusRouter.get("/stats", adminAuth, getCampusStats);

// Get total campus count
campusRouter.get("/count", adminAuth, getCampusCount);

// Get active campus count
campusRouter.get("/count/active", adminAuth, getActiveCampusCount);

// Get inactive campus count
campusRouter.get("/count/inactive", adminAuth, getInactiveCampusCount);

// Check campus slug availability
campusRouter.get("/check-slug/:slug", adminAuth, checkCampusSlug);

// Check whether a campus exists
campusRouter.get("/:id/exists", adminAuth, checkCampusExists);

// Get campus by slug (including inactive)
campusRouter.get("/slug/:slug", adminAuth, getCampusBySlug);

// Get campus by name
campusRouter.get("/name/:name", adminAuth, getCampusByName);

// Get campuses by county
campusRouter.get("/county/:county", adminAuth, getCampusesByCounty);

// Get campuses by town
campusRouter.get("/town/:town", adminAuth, getCampusesByTown);

// Get campus by ID
campusRouter.get("/:id", adminAuth, getCampusById);

// Update campus details
campusRouter.patch("/:id", adminAuth, updateCampus);

// Activate campus
campusRouter.patch("/:id/activate", adminAuth, activateCampus);

// Deactivate campus
campusRouter.patch("/:id/deactivate", adminAuth, deactivateCampus);

// Update campus status
campusRouter.patch("/:id/status", adminAuth, updateCampusStatus);

// Soft-delete campus
campusRouter.delete("/:id", adminAuth, deleteCampus);

export default campusRouter;
