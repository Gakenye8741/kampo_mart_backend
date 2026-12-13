// src/modules/listings/listings.controller.ts

import { Request, RequestHandler, Response } from "express";
import crypto from "crypto";
import type { ZodType, output } from "zod";

import {
  createListingService,
  getListingByIdService,
  getListingDetailsForActorService,
  getPublicListingDetailsByIdService,
  getListingsByIdsService,
  incrementListingViewCountService,
  listListingsService,
  getPublicListingsService,
  searchListingsService,
  getListingsByCampusService,
  getListingsByCategoryService,
  getMyListingsService,
  getSellerPublicListingsService,
  getPendingListingsService,
  getBoostedListingsService,
  getLatestListingsService,
  getPopularListingsService,
  getRelatedListingsService,
  updateListingService,
  updateListingPriceService,
  changeListingStatusService,
  submitListingForReviewService,
  unpublishListingService,
  markListingAsReservedService,
  markListingAsAvailableService,
  markListingAsSoldService,
  approveListingService,
  rejectListingService,
  approveListingsBulkService,
  relistListingService,
  activateListingBoostService,
  removeListingBoostService,
  getListingImagesService,
  addListingImagesService,
  removeListingImageService,
  setListingCoverImageService,
  reorderListingImagesService,
  deleteListingService,
  restoreListingService,
  permanentlyDeleteListingService,
  countPendingListingsService,
  getListingStatsService,
  getSellerListingStatsService,
  getListingPriceRangeService,
  getListingCountsByCategoryService,
  type ListingActor,
  type ListingStatus,
} from "./listings.service";

import {
  getActiveSessionByTokenHashService,
  getUserByIdService,
} from "../Auth/auth.service";

import {
  createListingValidator,
  updateListingValidator,
  updateListingPriceValidator,
  changeListingStatusValidator,
  rejectListingValidator,
  approveListingsBulkValidator,
  deleteListingValidator,
  activateListingBoostValidator,
  addListingImagesValidator,
  reorderListingImagesValidator,
  listingIdParamValidator,
  listingImageParamValidator,
  listingCampusParamValidator,
  listingCategoryParamValidator,
  listingSellerParamValidator,
  publicListingsQueryValidator,
  myListingsQueryValidator,
  adminListingsQueryValidator,
  searchListingsQueryValidator,
  pendingListingsQueryValidator,
  listingCarouselQueryValidator,
  relatedListingsQueryValidator,
  listingsByIdsQueryValidator,
  listingPriceRangeQueryValidator,
  listingStatsQueryValidator,
} from "../../validators/listing.validator";

import {
  sendListingSubmittedEmail,
  sendListingPublishedEmail,
  sendListingRejectedEmail,
  sendListingRemovedEmail,
  sendListingSoldEmail,
} from "../../middlewares/mailer";

/* =========================================================
   CONSTANTS & UTILS
   ========================================================= */

/** Must match the cookie name used by auth.controller. */
const SESSION_COOKIE_NAME = "kmp_session";

/**
 * Sellers with these trust tiers (and admins) skip moderation:
 * their new listings go live immediately and edits to live listings
 * do not need re-approval. Adjust to your own policy.
 */
const AUTO_APPROVE_TRUST_TIERS = ["trusted_trader", "campus_legend"];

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
 */
const requireUser = async (
  req: Request,
  res: Response
): Promise<{ user: SessionUser; actor: ListingActor } | null> => {
  const user = await getSessionUser(req);

  if (!user) {
    res.status(401).json({ error: "Not authenticated. Please log in." });
    return null;
  }

  return { user, actor: { id: user.id, role: user.role } };
};

/**
 * Requires a logged-in administrator. Sends 401/403 otherwise.
 */
const requireAdmin = async (
  req: Request,
  res: Response
): Promise<{ user: SessionUser; actor: ListingActor } | null> => {
  const auth = await requireUser(req, res);
  if (!auth) return null;

  if (auth.user.role !== "admin") {
    res.status(403).json({ error: "Only administrators can perform this action." });
    return null;
  }

  return auth;
};

const isTrustedSeller = (user: SessionUser): boolean =>
  user.role === "admin" || AUTO_APPROVE_TRUST_TIERS.includes(user.trustTier);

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
 */
const statusFromMessage = (message: string): number => {
  if (/not found/i.test(message)) return 404;
  if (/permission|only administrators/i.test(message)) return 403;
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

/* ---------------------- Email helpers ---------------------- */

/**
 * Runs an email send in the background. A mail failure is logged but
 * never breaks the request (same approach as the auth controller).
 */
const sendInBackground = (label: string, task: () => Promise<boolean>): void => {
  task()
    .then((sent) => {
      if (!sent) console.warn(`[LISTING EMAIL WARNING] ${label} was not delivered`);
    })
    .catch((mailError: any) => {
      console.error(
        `[LISTING MAILER FAILURE] ${label}:`,
        mailError?.message ?? mailError
      );
    });
};

interface EmailListing {
  id: string;
  title: string;
  priceKes: number;
  sellerId: string;
}

/**
 * Looks up the seller and sends the email that matches the new status.
 *
 * - pending -> "received, under review"
 * - active  -> "your listing is live"
 * - sold    -> "congrats, sold"
 * - removed -> "removed by an administrator" (only when someone
 *              other than the seller did it)
 */
const notifySellerOfStatus = async (
  listing: EmailListing & { status: ListingStatus },
  previousStatus: ListingStatus | undefined,
  actor: ListingActor,
  reason?: string
): Promise<void> => {
  if (previousStatus === listing.status) return;

  const seller =
    actor.id === listing.sellerId
      ? await getUserByIdService(actor.id)
      : await getUserByIdService(listing.sellerId);

  if (!seller?.email) return;

  const to = seller.email;
  const name = seller.fullName;
  const info = {
    id: listing.id,
    title: listing.title,
    priceKes: listing.priceKes,
  };

  switch (listing.status) {
    case "pending":
      sendInBackground(`submitted email to ${to}`, () =>
        sendListingSubmittedEmail(to, name, info)
      );
      break;

    case "active":
      // Reserved -> active is not news for the seller.
      if (previousStatus === "pending" || previousStatus === "draft") {
        sendInBackground(`published email to ${to}`, () =>
          sendListingPublishedEmail(to, name, info)
        );
      }
      break;

    case "sold":
      sendInBackground(`sold email to ${to}`, () =>
        sendListingSoldEmail(to, name, info)
      );
      break;

    case "removed":
      if (actor.id !== listing.sellerId) {
        sendInBackground(`removed email to ${to}`, () =>
          sendListingRemovedEmail(to, name, info, reason)
        );
      }
      break;

    default:
      break;
  }
};

/**
 * Wraps a seller-facing status action (submit, unpublish, reserve,
 * mark sold, ...) so every one of them handles errors and sends the
 * right email the same way.
 */
const statusActionHandler =
  (
    tag: string,
    message: string,
    action: (id: string, actor: ListingActor, user: SessionUser) => Promise<{
      id: string;
      title: string;
      priceKes: number;
      sellerId: string;
      status: ListingStatus;
    }>
  ): RequestHandler =>
  async (req, res) => {
    try {
      const auth = await requireUser(req, res);
      if (!auth) return;

      const params = parseOr400(listingIdParamValidator, req.params, res);
      if (!params) return;

      const before = await getListingByIdService(params.id);
      const listing = await action(params.id, auth.actor, auth.user);

      await notifySellerOfStatus(listing, before?.status, auth.actor);

      res.status(200).json({ message, listing });
    } catch (error: any) {
      handleError(res, error, tag, "Failed to update the listing");
    }
  };

/* =========================================================
   CREATE
   ========================================================= */

export const createListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const body = parseOr400(createListingValidator, req.body, res);
    if (!body) return;

    const { images, ...fields } = body;

    const listing = await createListingService(
      { ...fields, sellerId: auth.user.id },
      images,
      {
        autoApprove: isTrustedSeller(auth.user),
        // FIXED: actor is now required so the service can enforce
        // that non-admin sellers only post to their own campus.
        actor: auth.actor,
      }
    );

    // Email the seller (drafts are private, so no email for those)
    if (listing.status === "pending" || listing.status === "active") {
      await notifySellerOfStatus(listing, undefined, auth.actor);
    }

    const message =
      listing.status === "active"
        ? "Your listing is live! 🎉"
        : listing.status === "pending"
        ? "Listing submitted! 📝 We'll email you once it has been reviewed."
        : "Draft saved. ✅";

    res.status(201).json({ message, listing });
  } catch (error: any) {
    handleError(res, error, "CREATE LISTING ERROR", "Failed to create your listing");
  }
};

/* =========================================================
   PUBLIC READS
   ========================================================= */

/**
 * Public marketplace feed.
 *
 * FIXED: Now campus-scoped by default.
 *   - If `campusId` is present in the query, use it.
 *   - Otherwise fall back to the signed-in user's campus.
 *   - If neither, return 400 so the app can prompt for a campus.
 */
export const getPublicListings: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(publicListingsQueryValidator, req.query, res);
    if (!query) return;

    const sessionUser = await getSessionUser(req).catch(() => null);
    const campusId = query.campusId ?? sessionUser?.campusId ?? null;

    if (!campusId) {
      res.status(400).json({
        error: "Please select your campus to browse listings.",
      });
      return;
    }

    const result = await getPublicListingsService({ ...query, campusId });

    res.status(200).json({ message: "Listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "GET LISTINGS ERROR", "Failed to load listings");
  }
};

/**
 * Public marketplace search.
 *
 * FIXED: Same campus fallback as getPublicListings.
 *        Also, the service already restricts search to `active`
 *        listings only (no sold).
 */
export const searchListings: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(searchListingsQueryValidator, req.query, res);
    if (!query) return;

    const sessionUser = await getSessionUser(req).catch(() => null);
    const campusId = query.campusId ?? sessionUser?.campusId ?? null;

    if (!campusId) {
      res.status(400).json({
        error: "Please select your campus to search listings.",
      });
      return;
    }

    const { search, ...filters } = query;
    const result = await searchListingsService(search, { ...filters, campusId });

    res.status(200).json({ message: "Search results fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "SEARCH LISTINGS ERROR", "Failed to search listings");
  }
};

export const getListingsByCampus: RequestHandler = async (req, res) => {
  try {
    const params = parseOr400(listingCampusParamValidator, req.params, res);
    if (!params) return;

    const query = parseOr400(publicListingsQueryValidator, req.query, res);
    if (!query) return;

    const { campusId: _ignored, ...filters } = query;
    const result = await getListingsByCampusService(params.campusId, filters);

    res.status(200).json({ message: "Campus listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "CAMPUS LISTINGS ERROR", "Failed to load campus listings");
  }
};

export const getListingsByCategory: RequestHandler = async (req, res) => {
  try {
    const params = parseOr400(listingCategoryParamValidator, req.params, res);
    if (!params) return;

    const query = parseOr400(publicListingsQueryValidator, req.query, res);
    if (!query) return;

    const { categoryId: _ignored, ...filters } = query;
    const result = await getListingsByCategoryService(params.categoryId, filters);

    res.status(200).json({ message: "Category listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "CATEGORY LISTINGS ERROR", "Failed to load category listings");
  }
};

export const getSellerPublicListings: RequestHandler = async (req, res) => {
  try {
    const params = parseOr400(listingSellerParamValidator, req.params, res);
    if (!params) return;

    const query = parseOr400(publicListingsQueryValidator, req.query, res);
    if (!query) return;

    const result = await getSellerPublicListingsService(params.sellerId, query);

    res.status(200).json({ message: "Seller listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "SELLER LISTINGS ERROR", "Failed to load seller listings");
  }
};

/**
 * Public listing page. Also counts a view (not for the seller).
 */
export const getPublicListingById: RequestHandler = async (req, res) => {
  try {
    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const listing = await getPublicListingDetailsByIdService(params.id);

    if (!listing) {
      res.status(404).json({ error: "Listing not found" });
      return;
    }

    // Viewing is allowed without logging in; the viewer is optional.
    const viewer = await getSessionUser(req).catch(() => null);

    incrementListingViewCountService(params.id, viewer?.id).catch((error) =>
      console.error("[VIEW COUNT ERROR]", error?.message ?? error)
    );

    res.status(200).json({ message: "Listing fetched successfully ✅", listing });
  } catch (error: any) {
    handleError(res, error, "GET LISTING ERROR", "Failed to load the listing");
  }
};

export const getBoostedListings: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(listingCarouselQueryValidator, req.query, res);
    if (!query) return;

    const listings = await getBoostedListingsService(query.campusId, query.limit);

    res.status(200).json({ message: "Featured listings fetched successfully ✅", listings });
  } catch (error: any) {
    handleError(res, error, "BOOSTED LISTINGS ERROR", "Failed to load featured listings");
  }
};

export const getLatestListings: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(listingCarouselQueryValidator, req.query, res);
    if (!query) return;

    const listings = await getLatestListingsService(query.campusId, query.limit);

    res.status(200).json({ message: "Latest listings fetched successfully ✅", listings });
  } catch (error: any) {
    handleError(res, error, "LATEST LISTINGS ERROR", "Failed to load latest listings");
  }
};

export const getPopularListings: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(listingCarouselQueryValidator, req.query, res);
    if (!query) return;

    const listings = await getPopularListingsService(query.campusId, query.limit);

    res.status(200).json({ message: "Popular listings fetched successfully ✅", listings });
  } catch (error: any) {
    handleError(res, error, "POPULAR LISTINGS ERROR", "Failed to load popular listings");
  }
};

export const getRelatedListings: RequestHandler = async (req, res) => {
  try {
    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const query = parseOr400(relatedListingsQueryValidator, req.query, res);
    if (!query) return;

    const listings = await getRelatedListingsService(params.id, query.limit);

    res.status(200).json({ message: "Related listings fetched successfully ✅", listings });
  } catch (error: any) {
    handleError(res, error, "RELATED LISTINGS ERROR", "Failed to load related listings");
  }
};

/**
 * Saved items: GET /listings/by-ids?ids=a,b,c
 */
export const getListingsByIds: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(listingsByIdsQueryValidator, req.query, res);
    if (!query) return;

    const listings = await getListingsByIdsService(query.ids);

    res.status(200).json({ message: "Listings fetched successfully ✅", listings });
  } catch (error: any) {
    handleError(res, error, "LISTINGS BY IDS ERROR", "Failed to load listings");
  }
};

export const getListingPriceRange: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(listingPriceRangeQueryValidator, req.query, res);
    if (!query) return;

    const range = await getListingPriceRangeService(query);

    res.status(200).json({ message: "Price range fetched successfully ✅", range });
  } catch (error: any) {
    handleError(res, error, "PRICE RANGE ERROR", "Failed to load the price range");
  }
};

export const getListingCountsByCategory: RequestHandler = async (req, res) => {
  try {
    const query = parseOr400(listingStatsQueryValidator, req.query, res);
    if (!query) return;

    const counts = await getListingCountsByCategoryService(query.campusId);

    res.status(200).json({ message: "Category counts fetched successfully ✅", counts });
  } catch (error: any) {
    handleError(res, error, "CATEGORY COUNTS ERROR", "Failed to load category counts");
  }
};

/* =========================================================
   SELLER (LOGGED-IN) READS
   ========================================================= */

export const getMyListings: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const query = parseOr400(myListingsQueryValidator, req.query, res);
    if (!query) return;

    const result = await getMyListingsService(auth.user.id, query);

    res.status(200).json({ message: "Your listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "MY LISTINGS ERROR", "Failed to load your listings");
  }
};

/**
 * Full listing (any status) for its owner or an admin.
 */
export const getMyListingById: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const listing = await getListingDetailsForActorService(params.id, auth.actor);

    res.status(200).json({ message: "Listing fetched successfully ✅", listing });
  } catch (error: any) {
    handleError(res, error, "GET MY LISTING ERROR", "Failed to load the listing");
  }
};

export const getMyListingStats: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const stats = await getSellerListingStatsService(auth.user.id);

    res.status(200).json({ message: "Your listing stats fetched successfully ✅", stats });
  } catch (error: any) {
    handleError(res, error, "MY LISTING STATS ERROR", "Failed to load your stats");
  }
};

/* =========================================================
   UPDATE
   ========================================================= */

export const updateListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(updateListingValidator, req.body, res);
    if (!body) return;

    const before = await getListingByIdService(params.id);

    const listing = await updateListingService(params.id, auth.actor, body, {
      requireReapproval: !isTrustedSeller(auth.user),
    });

    // Editing a live listing can send it back for review
    const sentBackForReview =
      before?.status === "active" && listing.status === "pending";

    if (sentBackForReview) {
      await notifySellerOfStatus(listing, before?.status, auth.actor);
    }

    res.status(200).json({
      message: sentBackForReview
        ? "Listing updated. ✏️ Because you changed key details, it is back in review and we'll email you once it's approved."
        : "Listing updated successfully ✅",
      listing,
    });
  } catch (error: any) {
    handleError(res, error, "UPDATE LISTING ERROR", "Failed to update the listing");
  }
};

export const updateListingPrice: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(updateListingPriceValidator, req.body, res);
    if (!body) return;

    const listing = await updateListingPriceService(
      params.id,
      auth.actor,
      body.priceKes,
      body.isNegotiable
    );

    res.status(200).json({ message: "Price updated successfully 💸", listing });
  } catch (error: any) {
    handleError(res, error, "UPDATE PRICE ERROR", "Failed to update the price");
  }
};

/* =========================================================
   STATUS
   ========================================================= */

/**
 * Generic status change (sellers: allowed transitions only,
 * admins: any status).
 */
export const changeListingStatus: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(changeListingStatusValidator, req.body, res);
    if (!body) return;

    const before = await getListingByIdService(params.id);

    const listing = await changeListingStatusService(
      params.id,
      body.status,
      auth.actor,
      {
        reason: body.reason,
        autoApprove: isTrustedSeller(auth.user),
      }
    );

    await notifySellerOfStatus(listing, before?.status, auth.actor, body.reason);

    res.status(200).json({
      message: `Listing is now ${listing.status} ✅`,
      listing,
    });
  } catch (error: any) {
    handleError(res, error, "CHANGE STATUS ERROR", "Failed to change the listing status");
  }
};

export const submitListingForReview: RequestHandler = statusActionHandler(
  "SUBMIT LISTING ERROR",
  "Listing submitted! 📝 We'll email you once it has been reviewed.",
  (id, actor, user) =>
    submitListingForReviewService(id, actor, {
      autoApprove: isTrustedSeller(user),
    })
);

export const unpublishListing: RequestHandler = statusActionHandler(
  "UNPUBLISH LISTING ERROR",
  "Listing taken offline. ✅",
  (id, actor) => unpublishListingService(id, actor)
);

export const markListingAsReserved: RequestHandler = statusActionHandler(
  "RESERVE LISTING ERROR",
  "Listing marked as reserved. 🤝",
  (id, actor) => markListingAsReservedService(id, actor)
);

export const markListingAsAvailable: RequestHandler = statusActionHandler(
  "AVAILABLE LISTING ERROR",
  "Listing is available again. ✅",
  (id, actor) => markListingAsAvailableService(id, actor)
);

export const markListingAsSold: RequestHandler = statusActionHandler(
  "SOLD LISTING ERROR",
  "Listing marked as sold. 💰 Congrats!",
  (id, actor) => markListingAsSoldService(id, actor)
);

export const relistListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const listing = await relistListingService(params.id, auth.actor);

    res.status(200).json({ message: "Listing relisted successfully 🔁", listing });
  } catch (error: any) {
    handleError(res, error, "RELIST LISTING ERROR", "Failed to relist the listing");
  }
};

/* =========================================================
   DELETE
   ========================================================= */

export const deleteListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    // DELETE requests may have no body
    const body = parseOr400(deleteListingValidator, req.body ?? {}, res);
    if (!body) return;

    const before = await getListingByIdService(params.id);

    const listing = await deleteListingService(params.id, auth.actor, body.reason);

    // Tell the seller when an admin removed their listing
    await notifySellerOfStatus(listing, before?.status, auth.actor, body.reason);

    res.status(200).json({ message: "Listing deleted successfully 🗑️", listing });
  } catch (error: any) {
    handleError(res, error, "DELETE LISTING ERROR", "Failed to delete the listing");
  }
};

/* =========================================================
   IMAGES
   ========================================================= */

export const getListingImages: RequestHandler = async (req, res) => {
  try {
    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const images = await getListingImagesService(params.id);

    res.status(200).json({ message: "Images fetched successfully ✅", images });
  } catch (error: any) {
    handleError(res, error, "GET IMAGES ERROR", "Failed to load images");
  }
};

export const addListingImages: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(addListingImagesValidator, req.body, res);
    if (!body) return;

    const images = await addListingImagesService(params.id, auth.actor, body.images);

    res.status(201).json({ message: "Images added successfully 📸", images });
  } catch (error: any) {
    handleError(res, error, "ADD IMAGES ERROR", "Failed to add images");
  }
};

export const removeListingImage: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingImageParamValidator, req.params, res);
    if (!params) return;

    const removed = await removeListingImageService(params.id, params.imageId, auth.actor);

    // TODO: also delete `removed.url` from your file storage (Cloudinary, S3, ...)

    res.status(200).json({ message: "Image removed successfully ✅", image: removed });
  } catch (error: any) {
    handleError(res, error, "REMOVE IMAGE ERROR", "Failed to remove the image");
  }
};

export const setListingCoverImage: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingImageParamValidator, req.params, res);
    if (!params) return;

    const images = await setListingCoverImageService(params.id, params.imageId, auth.actor);

    res.status(200).json({ message: "Cover image updated ✅", images });
  } catch (error: any) {
    handleError(res, error, "SET COVER ERROR", "Failed to set the cover image");
  }
};

export const reorderListingImages: RequestHandler = async (req, res) => {
  try {
    const auth = await requireUser(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(reorderListingImagesValidator, req.body, res);
    if (!body) return;

    const images = await reorderListingImagesService(params.id, auth.actor, body.items);

    res.status(200).json({ message: "Images reordered ✅", images });
  } catch (error: any) {
    handleError(res, error, "REORDER IMAGES ERROR", "Failed to reorder images");
  }
};

/* =========================================================
   ADMIN — MODERATION
   ========================================================= */

export const adminListListings: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const query = parseOr400(adminListingsQueryValidator, req.query, res);
    if (!query) return;

    const result = await listListingsService(query);

    res.status(200).json({ message: "Listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "ADMIN LISTINGS ERROR", "Failed to load listings");
  }
};

export const getPendingListings: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const query = parseOr400(pendingListingsQueryValidator, req.query, res);
    if (!query) return;

    const result = await getPendingListingsService(query);

    res.status(200).json({ message: "Pending listings fetched successfully ✅", ...result });
  } catch (error: any) {
    handleError(res, error, "PENDING LISTINGS ERROR", "Failed to load pending listings");
  }
};

export const countPendingListings: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const total = await countPendingListingsService();

    res.status(200).json({ message: "Pending count fetched successfully ✅", total });
  } catch (error: any) {
    handleError(res, error, "PENDING COUNT ERROR", "Failed to count pending listings");
  }
};

export const approveListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const listing = await approveListingService(params.id, auth.actor);

    await notifySellerOfStatus(listing, "pending", auth.actor);

    res.status(200).json({ message: "Listing approved and published. ✅", listing });
  } catch (error: any) {
    handleError(res, error, "APPROVE LISTING ERROR", "Failed to approve the listing");
  }
};

export const rejectListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(rejectListingValidator, req.body, res);
    if (!body) return;

    const listing = await rejectListingService(params.id, auth.actor, body.reason);

    // Tell the seller why it was rejected
    const seller = await getUserByIdService(listing.sellerId);

    if (seller?.email) {
      const to = seller.email;

      sendInBackground(`rejected email to ${to}`, () =>
        sendListingRejectedEmail(
          to,
          seller.fullName,
          {
            id: listing.id,
            title: listing.title,
            priceKes: listing.priceKes,
          },
          body.reason
        )
      );
    }

    res.status(200).json({ message: "Listing rejected. The seller has been notified. 📩", listing });
  } catch (error: any) {
    handleError(res, error, "REJECT LISTING ERROR", "Failed to reject the listing");
  }
};

export const approveListingsBulk: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const body = parseOr400(approveListingsBulkValidator, req.body, res);
    if (!body) return;

    const result = await approveListingsBulkService(body.ids, auth.actor);

    // Email every seller whose listing just went live (best-effort)
    if (result.ids.length > 0) {
      const approvedListings = await getListingsByIdsService(result.ids, false);
      const sellers = new Map<string, SessionUser | undefined>();

      for (const listing of approvedListings) {
        if (!sellers.has(listing.sellerId)) {
          sellers.set(listing.sellerId, await getUserByIdService(listing.sellerId));
        }

        const seller = sellers.get(listing.sellerId);
        if (!seller?.email) continue;

        const to = seller.email;

        sendInBackground(`published email to ${to}`, () =>
          sendListingPublishedEmail(to, seller.fullName, {
            id: listing.id,
            title: listing.title,
            priceKes: listing.priceKes,
          })
        );
      }
    }

    res.status(200).json({
      message: `${result.approved} listing${result.approved === 1 ? "" : "s"} approved. ✅`,
      ...result,
    });
  } catch (error: any) {
    handleError(res, error, "BULK APPROVE ERROR", "Failed to approve listings");
  }
};

export const restoreListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const listing = await restoreListingService(params.id, auth.actor);

    res.status(200).json({ message: "Listing restored and sent back to review. ✅", listing });
  } catch (error: any) {
    handleError(res, error, "RESTORE LISTING ERROR", "Failed to restore the listing");
  }
};

export const permanentlyDeleteListing: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const { listing, imageUrls } = await permanentlyDeleteListingService(
      params.id,
      auth.actor
    );

    // TODO: delete every URL in `imageUrls` from your file storage

    res.status(200).json({
      message: "Listing permanently deleted. 🗑️",
      listing,
      imageUrls,
    });
  } catch (error: any) {
    handleError(res, error, "PERMANENT DELETE ERROR", "Failed to permanently delete the listing");
  }
};

export const getListingStats: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const query = parseOr400(listingStatsQueryValidator, req.query, res);
    if (!query) return;

    const stats = await getListingStatsService(query.campusId);

    res.status(200).json({ message: "Listing stats fetched successfully ✅", stats });
  } catch (error: any) {
    handleError(res, error, "LISTING STATS ERROR", "Failed to load listing stats");
  }
};

/* =========================================================
   ADMIN — BOOSTS
   ========================================================= */

export const activateListingBoost: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const body = parseOr400(activateListingBoostValidator, req.body, res);
    if (!body) return;

    const listing = await activateListingBoostService(params.id, body.boostExpiresAt);

    res.status(200).json({ message: "Listing boosted. 🚀", listing });
  } catch (error: any) {
    handleError(res, error, "ACTIVATE BOOST ERROR", "Failed to boost the listing");
  }
};

export const removeListingBoost: RequestHandler = async (req, res) => {
  try {
    const auth = await requireAdmin(req, res);
    if (!auth) return;

    const params = parseOr400(listingIdParamValidator, req.params, res);
    if (!params) return;

    const listing = await removeListingBoostService(params.id);

    res.status(200).json({ message: "Boost removed. ✅", listing });
  } catch (error: any) {
    handleError(res, error, "REMOVE BOOST ERROR", "Failed to remove the boost");
  }
};