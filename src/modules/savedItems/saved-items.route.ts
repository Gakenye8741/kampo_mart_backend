// src/modules/saved-items/saved-items.route.ts

import { Router } from "express";

import { adminAuth, anyAuthenticatedUser } from "../../middlewares/auth.middleware";

import {
  // Save / unsave / toggle
  saveItem,
  toggleSavedItem,
  unsaveItem,
  removeSavedItemById,
  clearSavedItems,

  // Reads
  listSavedItems,
  getMySavedListings,
  getSavedStatus,
  checkItemSaved,
  getSavedItemCounts,

  // Admin
  cleanupOrphanedSavedItems,
} from "./saved-items.controller";

const savedItemsRouter = Router();

/*
 * ORDER MATTERS.
 * Fixed paths (/listings, /counts, /toggle, /status, /admin/...) must be
 * registered BEFORE the dynamic "/:id" and "/:itemType/:itemId" routes,
 * otherwise Express treats "listings", "counts" or "admin" as an id or
 * an item type.
 *
 * Access levels:
 *   anyAuthenticatedUser    any logged-in user. Favorites are always
 *                           private: the controller reads the user from
 *                           the session, never from the request, so a
 *                           user can only ever touch their own list.
 *   adminAuth               administrators only
 *
 * There are NO public routes in this module.
 */

/* =========================================================
   FAVORITES — LIST & COUNTS         (any logged-in user)
   ========================================================= */

savedItemsRouter.get("/", anyAuthenticatedUser, listSavedItems);
savedItemsRouter.get("/listings", anyAuthenticatedUser, getMySavedListings);
savedItemsRouter.get("/counts", anyAuthenticatedUser, getSavedItemCounts);

/* =========================================================
   FAVORITES — SAVE, TOGGLE & BULK STATUS
   ========================================================= */

savedItemsRouter.post("/", anyAuthenticatedUser, saveItem);
savedItemsRouter.post("/toggle", anyAuthenticatedUser, toggleSavedItem);
savedItemsRouter.post("/status", anyAuthenticatedUser, getSavedStatus);

/* =========================================================
   FAVORITES — CLEAR ALL
   ========================================================= */

savedItemsRouter.delete("/", anyAuthenticatedUser, clearSavedItems);

/* =========================================================
   ADMIN — MAINTENANCE               (admin only)
   ========================================================= */

savedItemsRouter.post("/admin/cleanup", adminAuth, cleanupOrphanedSavedItems);

/* =========================================================
   SINGLE ITEM — CHECK & UNSAVE BY TYPE + ITEM ID
   ========================================================= */

savedItemsRouter.get("/:itemType/:itemId", anyAuthenticatedUser, checkItemSaved);
savedItemsRouter.delete("/:itemType/:itemId", anyAuthenticatedUser, unsaveItem);

/* =========================================================
   SINGLE ITEM — REMOVE BY SAVED ITEM ID
   (used by the remove button on the favorites screen)
   ========================================================= */

savedItemsRouter.delete("/:id", anyAuthenticatedUser, removeSavedItemById);

export default savedItemsRouter;