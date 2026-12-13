// src/modules/listings/listing.route.ts

import { Router } from "express";

import { adminAuth, anyAuthenticatedUser } from "../../middlewares/auth.middleware";

import {
  // Create
  createListing,

  // Public reads
  getPublicListings,
  searchListings,
  getBoostedListings,
  getLatestListings,
  getPopularListings,
  getListingsByIds,
  getListingPriceRange,
  getListingCountsByCategory,
  getListingsByCampus,
  getListingsByCategory,
  getSellerPublicListings,
  getPublicListingById,
  getRelatedListings,
  getListingImages,

  // Seller reads
  getMyListings,
  getMyListingStats,
  getMyListingById,

  // Update
  updateListing,
  updateListingPrice,

  // Status
  changeListingStatus,
  submitListingForReview,
  unpublishListing,
  markListingAsReserved,
  markListingAsAvailable,
  markListingAsSold,
  relistListing,

  // Delete
  deleteListing,

  // Images
  addListingImages,
  removeListingImage,
  setListingCoverImage,
  reorderListingImages,

  // Admin
  adminListListings,
  getPendingListings,
  countPendingListings,
  getListingStats,
  approveListingsBulk,
  approveListing,
  rejectListing,
  restoreListing,
  permanentlyDeleteListing,
  activateListingBoost,
  removeListingBoost,
} from "./listing.controller";

const listingsRouter = Router();

/*
 * ORDER MATTERS.
 * Fixed paths (/search, /me, /admin/...) must be registered BEFORE
 * the "/:id" routes, otherwise Express treats "search", "me" or
 * "admin" as a listing id.
 *
 * Access levels:
 *   (no middleware)         public, anyone can call it
 *   anyAuthenticatedUser    any logged-in user (students, businesses,
 *                           landlords, brands, ambassadors, admins)
 *   adminAuth               administrators only
 *
 * Ownership ("only the seller or an admin") is enforced by the
 * service layer, so anyAuthenticatedUser is enough on seller routes.
 *
 * FIXED: The public feed (GET /) and search (GET /search) now require
 *        a campus context. That is enforced in the controller (it
 *        falls back to the signed-in user's campus and returns 400
 *        if neither is available) — no middleware change needed here.
 */

/* =========================================================
   PUBLIC — FEEDS & SEARCH
   ========================================================= */

listingsRouter.get("/", getPublicListings);
listingsRouter.get("/search", searchListings);
listingsRouter.get("/featured", getBoostedListings);
listingsRouter.get("/latest", getLatestListings);
listingsRouter.get("/popular", getPopularListings);
listingsRouter.get("/by-ids", getListingsByIds);
listingsRouter.get("/price-range", getListingPriceRange);
listingsRouter.get("/category-counts", getListingCountsByCategory);

listingsRouter.get("/campus/:campusId", getListingsByCampus);
listingsRouter.get("/category/:categoryId", getListingsByCategory);
listingsRouter.get("/seller/:sellerId", getSellerPublicListings);

/* =========================================================
   SELLER — CREATE & "MY LISTINGS"   (any logged-in user)
   ========================================================= */

listingsRouter.post("/", anyAuthenticatedUser, createListing);

listingsRouter.get("/me", anyAuthenticatedUser, getMyListings);
listingsRouter.get("/me/stats", anyAuthenticatedUser, getMyListingStats);
listingsRouter.get("/me/:id", anyAuthenticatedUser, getMyListingById);

/* =========================================================
   ADMIN — MODERATION & STATS        (admin only)
   ========================================================= */

listingsRouter.get("/admin/all", adminAuth, adminListListings);
listingsRouter.get("/admin/pending", adminAuth, getPendingListings);
listingsRouter.get("/admin/pending/count", adminAuth, countPendingListings);
listingsRouter.get("/admin/stats", adminAuth, getListingStats);
listingsRouter.post("/admin/approve-bulk", adminAuth, approveListingsBulk);

/* =========================================================
   SINGLE LISTING — PUBLIC READS
   (no middleware: the page is public, a logged-in viewer is
   detected inside the controller so the seller's own views
   are not counted)
   ========================================================= */

listingsRouter.get("/:id", getPublicListingById);
listingsRouter.get("/:id/related", getRelatedListings);
listingsRouter.get("/:id/images", getListingImages);

/* =========================================================
   SINGLE LISTING — UPDATE           (owner or admin)
   ========================================================= */

listingsRouter.patch("/:id", anyAuthenticatedUser, updateListing);
listingsRouter.patch("/:id/price", anyAuthenticatedUser, updateListingPrice);

/* =========================================================
   SINGLE LISTING — STATUS           (owner or admin)
   ========================================================= */

listingsRouter.patch("/:id/status", anyAuthenticatedUser, changeListingStatus);
listingsRouter.post("/:id/submit", anyAuthenticatedUser, submitListingForReview);
listingsRouter.post("/:id/unpublish", anyAuthenticatedUser, unpublishListing);
listingsRouter.post("/:id/reserve", anyAuthenticatedUser, markListingAsReserved);
listingsRouter.post("/:id/available", anyAuthenticatedUser, markListingAsAvailable);
listingsRouter.post("/:id/sold", anyAuthenticatedUser, markListingAsSold);
listingsRouter.post("/:id/relist", anyAuthenticatedUser, relistListing);

/* =========================================================
   SINGLE LISTING — IMAGES           (owner or admin)
   ========================================================= */

listingsRouter.post("/:id/images", anyAuthenticatedUser, addListingImages);
listingsRouter.put("/:id/images/reorder", anyAuthenticatedUser, reorderListingImages);
listingsRouter.patch(
  "/:id/images/:imageId/cover",
  anyAuthenticatedUser,
  setListingCoverImage
);
listingsRouter.delete("/:id/images/:imageId", anyAuthenticatedUser, removeListingImage);

/* =========================================================
   SINGLE LISTING — ADMIN ACTIONS    (admin only)
   ========================================================= */

listingsRouter.post("/:id/approve", adminAuth, approveListing);
listingsRouter.post("/:id/reject", adminAuth, rejectListing);
listingsRouter.post("/:id/restore", adminAuth, restoreListing);
listingsRouter.delete("/:id/permanent", adminAuth, permanentlyDeleteListing);

listingsRouter.post("/:id/boost", adminAuth, activateListingBoost);
listingsRouter.delete("/:id/boost", adminAuth, removeListingBoost);

/* =========================================================
   SINGLE LISTING — DELETE           (owner or admin)
   ========================================================= */

listingsRouter.delete("/:id", anyAuthenticatedUser, deleteListing);

export default listingsRouter;