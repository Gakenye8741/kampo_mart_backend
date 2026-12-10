// src/modules/saved-items/saved-items.controller.ts

import { Request, RequestHandler, Response } from "express";
import crypto from "crypto";
import type { ZodType, output } from "zod";

import {
  saveItemService,
  unsaveItemService,
  removeSavedItemByIdService,
  clearSavedItemsService,
  toggleSavedItemService,
  isItemSavedService,
  getSavedStatusService,
  listSavedItemsService,
  getMySavedListingsService,
  getSavedItemCountsService,
  deleteOrphanedSavedItemsService,
} from "./saved-items.service";

import {
  getActiveSessionByTokenHashService,
  getUserByIdService,
} from "../Auth/auth.service";

import {
  saveItemValidator,
  toggleSavedItemValidator,
  unsaveItemParamsValidator,
  savedItemIdParamValidator,
  listSavedItemsQueryValidator,
  savedStatusValidator,
  clearSavedItemsQueryValidator,
} from "../../validators/saved-items.validator";

/* =========================================================
   CONSTANTS & UTILS
   ========================================================= */

/** Must match the cookie name used by auth.controller. */
const SESSION_COOKIE_NAME = "kmp_session";

const hashString = (input: string): string =>
  crypto.createHash("sha256").update(input).digest("hex");

type SessionUser = NonNullable<Awaited<ReturnType<typeof getUserByIdService>>>;

/**
 * Reads the session cookie and returns the active user, or null.
 */
const getSessionUser = async (req: Request): Promise<SessionUser | null> => {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  if (!rawToken) return null;

  const session = await getActiveSessionByTokenHashService(hashString(rawToken));
  if (!session) return null;

  const user = await getUserByIdService(session.userId);
  if (!user || !user.isActive) return null;

  return user;
};

/**
 * Requires a logged-in user. Sends 401 and returns null otherwise.
 *
 * Every saved-items endpoint is private: favorites always belong to the
 * logged-in user, and the user ID is NEVER read from the request body,
 * params or query.
 */
const requireUser = async (
  req: Request,
  res: Response
): Promise<{ user: SessionUser } | null> => {
  const user = await getSessionUser(req);

  if (!user) {
    res.status(401).json({ error: "Not authenticated. Please log in." });
    return null;
  }

  return { user };
};

/**
 * Requires a logged-in administrator. Sends 401/403 otherwise.
 */
const requireAdmin = async (
  req: Request,
  res: Response
): Promise<{ user: SessionUser } | null> => {
  const auth = await requireUser(req, res);
  if (!auth) return null;

  if (auth.user.role !== "admin") {
    res.status(403).json({ error: "Only administrators can perform this action." });
    return null;
  }

  return auth;
};

/**
 * Validates `data` against `schema`. Sends 400 and returns null on failure.
 */
const parseOr400 = <S extends ZodType>(
  schema: S,
  data: unknown,
  res: Response
): output<S> | null => {
  const result = schema.safeParse(data);

  if (!result.success) {
    res.status(400).json({ error: result.error.issues });
    return null;
  }

  return result.data;
};

/**
 * Maps the service layer's error messages to HTTP status codes.
 *
 * - "... not found"               -> 404
 * - "... no longer available"     -> 409 (the item exists but can't be saved)
 * - "permission" / "not active"   -> 403
 * - "Failed to ..."               -> 500
 * - everything else (validation,
 *   "cannot save your own",
 *   "save up to 500")             -> 400
 */
const statusFromMessage = (message: string): number => {
  if (/not found/i.test(message)) return 404;
  if (/no longer available/i.test(message)) return 409;
  if (/permission|only administrators|account is not active/i.test(message)) return 403;
  if (/^failed to/i.test(message)) return 500;
  return 400;
};

const handleError = (
  res: Response,
  error: any,
  tag: string,
  fallback: string
): void => {
  console.error(`[${tag}]`, error);

  const message: string = error?.message || fallback;
  res.status(statusFromMessage(message)).json({ error: message });
};

/* =========================================================
   SAVE / UNSAVE / TOGGLE
   ========================================================= */

/**
 * POST /saved
 * Body: { itemType?: "listing" (default), itemId }
 *
 * Saving is idempotent:
 * - newly saved  -> 201
 * - already saved -> 200 (no double counting)
 */
export const saveItem: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const body = parseOr400(saveItemValidator, req.body, res);
    if (!body) return;

    const result = await saveItemService(auth.user.id, body.itemType, body.itemId);

    res.status(result.alreadySaved ? 200 : 201).json({
      message: result.alreadySaved
        ? "Already in your favorites ✅"
        : "Saved to your favorites! ❤️",
      ...result,
    });
  } catch (error: any) {
    handleError(res, error, "SAVE ITEM ERROR", "Failed to save the item");
  }
};

/**
 * POST /saved/toggle
 * Body: { itemType?: "listing" (default), itemId }
 *
 * The heart button: saves if not saved, removes if saved.
 * The response holds the state AFTER the toggle, so the app can update
 * the heart and the counter without another request.
 */
export const toggleSavedItem: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const body = parseOr400(toggleSavedItemValidator, req.body, res);
    if (!body) return;

    const result = await toggleSavedItemService(
      auth.user.id,
      body.itemType,
      body.itemId
    );

    res.status(200).json({
      message: result.saved
        ? "Saved to your favorites! ❤️"
        : "Removed from your favorites. ✅",
      ...result,
    });
  } catch (error: any) {
    handleError(res, error, "TOGGLE SAVED ITEM ERROR", "Failed to update your favorites");
  }
};

/**
 * DELETE /saved/:itemType/:itemId
 *
 * Idempotent: removing something that is not saved still returns 200
 * (with removed: false) so a double tap never shows an error.
 */
export const unsaveItem: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(unsaveItemParamsValidator, req.params, res);
    if (!params) return;

    const result = await unsaveItemService(
      auth.user.id,
      params.itemType,
      params.itemId
    );

    res.status(200).json({
      message: result.removed
        ? "Removed from your favorites. ✅"
        : "This item was not in your favorites.",
      ...result,
    });
  } catch (error: any) {
    handleError(res, error, "UNSAVE ITEM ERROR", "Failed to remove the item");
  }
};

/**
 * DELETE /saved/:id
 *
 * Removes a favorite using the saved_items row ID. Used by the
 * favorites screen, where every row (even one whose item is no longer
 * available) already has its own ID.
 */
export const removeSavedItemById: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(savedItemIdParamValidator, req.params, res);
    if (!params) return;

    const result = await removeSavedItemByIdService(params.id, auth.user.id);

    res.status(200).json({
      message: "Removed from your favorites. ✅",
      ...result,
    });
  } catch (error: any) {
    handleError(res, error, "REMOVE SAVED ITEM ERROR", "Failed to remove the saved item");
  }
};

/**
 * DELETE /saved
 * Query: ?itemType=listing (optional)
 *
 * Clears the whole favorites list, or only one type.
 */
export const clearSavedItems: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const query = parseOr400(clearSavedItemsQueryValidator, req.query, res);
    if (!query) return;

    const removed = await clearSavedItemsService(auth.user.id, query.itemType);

    res.status(200).json({
      message:
        removed === 0
          ? "Your favorites list was already empty."
          : `${removed} item${removed === 1 ? "" : "s"} removed from your favorites. 🗑️`,
      removed,
    });
  } catch (error: any) {
    handleError(res, error, "CLEAR SAVED ITEMS ERROR", "Failed to clear your favorites");
  }
};

/* =========================================================
   READS
   ========================================================= */

/**
 * GET /saved
 * Query: ?itemType=&page=&limit=&sortOrder=
 *
 * The favorites screen. Each row carries the real item (listing card or
 * summary) and an isAvailable flag so items that disappeared since they
 * were saved can be shown as "No longer available".
 */
export const listSavedItems: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const query = parseOr400(listSavedItemsQueryValidator, req.query, res);
    if (!query) return;

    const result = await listSavedItemsService(auth.user.id, query);

    res.status(200).json({ message: "Saved items fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "LIST SAVED ITEMS ERROR", "Failed to load your favorites");
  }
};

/**
 * GET /saved/listings
 * Query: ?page=&limit=&sortOrder=
 *
 * Shortcut for the marketplace "Saved" tab. Any itemType in the query
 * is ignored: this endpoint always returns listings.
 */
export const getMySavedListings: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const query = parseOr400(listSavedItemsQueryValidator, req.query, res);
    if (!query) return;

    const { itemType: _ignored, ...filters } = query;
    const result = await getMySavedListingsService(auth.user.id, filters);

    res.status(200).json({ message: "Saved listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "MY SAVED LISTINGS ERROR", "Failed to load your saved listings");
  }
};

/**
 * POST /saved/status
 * Body: { itemType?: "listing" (default), ids: string[] }
 *
 * Call ONCE per page of a feed to know which cards should show a filled
 * heart, instead of one request per card.
 *
 * Response: { status: { "<id>": true | false, ... } }
 */
export const getSavedStatus: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const body = parseOr400(savedStatusValidator, req.body, res);
    if (!body) return;

    const status = await getSavedStatusService(auth.user.id, body.itemType, body.ids);

    res.status(200).json({ message: "Saved status fetched successfully ✅", status });
  } catch (error: any) {
    handleError(res, error, "SAVED STATUS ERROR", "Failed to check your favorites");
  }
};

/**
 * GET /saved/:itemType/:itemId
 *
 * Is this single item in my favorites? Handy on a detail page.
 * (Uses the same { itemType, itemId } params as the unsave endpoint.)
 */
export const checkItemSaved: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(unsaveItemParamsValidator, req.params, res);
    if (!params) return;

    const saved = await isItemSavedService(
      auth.user.id,
      params.itemType,
      params.itemId
    );

    res.status(200).json({ message: "Saved status fetched successfully ✅", saved });
  } catch (error: any) {
    handleError(res, error, "CHECK SAVED ITEM ERROR", "Failed to check your favorites");
  }
};

/**
 * GET /saved/counts
 *
 * Totals for the tab badges on the favorites screen:
 * { total, byType: { listing, service, hostel, ... } }
 */
export const getSavedItemCounts: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const counts = await getSavedItemCountsService(auth.user.id);

    res.status(200).json({ message: "Saved item counts fetched successfully ✅", counts });
  } catch (error: any) {
    handleError(res, error, "SAVED COUNTS ERROR", "Failed to load your favorites counts");
  }
};

/* =========================================================
   ADMIN — MAINTENANCE
   ========================================================= */

/**
 * POST /admin/saved/cleanup
 *
 * Removes saved items whose target row was permanently deleted.
 * savedItems.itemId has no foreign key, so this is the safety net.
 * Normally run from a weekly cron job; this endpoint lets an admin
 * trigger it manually.
 */
export const cleanupOrphanedSavedItems: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const removed = await deleteOrphanedSavedItemsService();

    res.status(200).json({
      message:
        removed === 0
          ? "No orphaned saved items found. ✅"
          : `${removed} orphaned saved item${removed === 1 ? "" : "s"} removed. 🧹`,
      removed,
    });
  } catch (error: any) {
    handleError(res, error, "SAVED CLEANUP ERROR", "Failed to clean up saved items");
  }
};