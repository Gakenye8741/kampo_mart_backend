// services.controller.ts
import type { RequestHandler } from "express";

import {
    type ServiceActor,
    // Providers — create / read
    createServiceProviderService,
    getPublicServiceProviderDetailsByIdService,
    getPublicServiceProviderDetailsBySlugService,
    getServiceProviderDetailsForActorService,
    incrementServiceProviderViewCountService,
    // Providers — lists
    listServiceProvidersService,
    getPublicServiceProvidersService,
    searchServiceProvidersService,
    getServiceProvidersByCampusService,
    getServiceProvidersByCategoryService,
    getMyServiceProvidersService,
    getPendingServiceProvidersService,
    getFeaturedServiceProvidersService,
    getLatestServiceProvidersService,
    // Providers — update / status
    updateServiceProviderService,
    changeServiceProviderStatusService,
    submitServiceProviderForReviewService,
    unpublishServiceProviderService,
    approveServiceProviderService,
    rejectServiceProviderService,
    suspendServiceProviderService,
    reinstateServiceProviderService,
    approveServiceProvidersBulkService,
    verifyServiceProviderService,
    unverifyServiceProviderService,
    // Providers — delete / exists
    deleteServiceProviderService,
    restoreServiceProviderService,
    serviceProviderExistsService,
    // Services — create / read
    createServiceService,
    getPublicServiceDetailsByIdService,
    getServiceDetailsForActorService,
    // Services — lists
    listServicesService,
    getPublicServicesService,
    searchServicesService,
    getServicesByCampusService,
    getServicesByCategoryService,
    getServicesByProviderService,
    getMyServicesService,
    getPendingServicesService,
    getLatestServicesService,
    getTopRatedServicesService,
    getRelatedServicesService,
    // Services — update / status
    updateServiceService,
    updateServicePriceService,
    setServiceAvailabilityService,
    changeServiceStatusService,
    submitServiceForReviewService,
    unpublishServiceService,
    approveServiceService,
    rejectServiceService,
    suspendServiceService,
    reinstateServiceService,
    approveServicesBulkService,
    // Services — delete / exists
    deleteServiceService,
    restoreServiceService,
    permanentlyDeleteServiceService,
    serviceExistsService,
    // Images
    getServiceImagesService,
    addServiceImagesService,
    removeServiceImageService,
    setServiceCoverImageService,
    reorderServiceImagesService,
    // Stats & counts
    getServiceProviderStatsService,
    getServiceStatsService,
    getOwnerServiceStatsService,
    getServicePriceRangeService,
    getServiceCountsByCategoryService,
    countPendingServiceProvidersService,
    countPendingServicesService,
} from "./service.service";

import {
    // Providers
    createServiceProviderValidator,
    updateServiceProviderValidator,
    serviceProviderIdValidator,
    serviceProviderSlugParamValidator,
    listPublicServiceProvidersValidator,
    listServiceProvidersValidator,
    searchServiceProvidersValidator,
    featuredServiceProvidersQueryValidator,
    latestServiceProvidersQueryValidator,
    bulkServiceProviderIdsValidator,
    // Status / moderation
    changeServiceStatusValidator,
    submitForReviewValidator,
    rejectServiceValidator,
    suspendServiceValidator,
    unverifyServiceProviderValidator,
    deleteServiceValidator,
    // Services
    createServiceValidator,
    updateServiceValidator,
    updateServicePriceValidator,
    setServiceAvailabilityValidator,
    serviceIdValidator,
    serviceImageParamsValidator,
    listPublicServicesValidator,
    listServicesValidator,
    searchServicesValidator,
    serviceCarouselQueryValidator,
    relatedServicesQueryValidator,
    bulkServiceIdsValidator,
    // Images
    addServiceImagesValidator,
    reorderServiceImagesValidator,
    // Stats / filters
    serviceStatsQueryValidator,
    servicePriceRangeQueryValidator,
    serviceCategoryCountsQueryValidator,
    serviceCampusParamValidator,
    serviceCategoryParamValidator,
} from "../../validators/services.validator";

/* =========================================================
   SHARED RESPONSE HELPERS
========================================================= */

const sendSuccess = (
    res: Parameters<RequestHandler>[1],
    statusCode: number,
    message: string,
    data?: unknown
) => {
    return res.status(statusCode).json({
        success: true,
        message,
        ...(data !== undefined && { data }),
    });
};

const sendError = (
    res: Parameters<RequestHandler>[1],
    statusCode: number,
    message: string,
    errors?: unknown
) => {
    return res.status(statusCode).json({
        success: false,
        message,
        ...(errors !== undefined && { errors }),
    });
};

const getErrorMessage = (error: unknown): string => {
    if (error instanceof Error) {
        return error.message;
    }

    return "An unexpected error occurred.";
};

const isDuplicateError = (error: unknown): boolean => {
    if (
        typeof error === "object" &&
        error !== null &&
        "code" in error
    ) {
        return (error as { code?: string }).code === "23505";
    }

    return false;
};

/**
 * Maps the business-rule errors thrown by the services
 * service to the right HTTP status.
 *
 * Order matters: the most specific checks come first.
 */
const getServiceErrorStatus = (error: unknown): number | null => {
    if (!(error instanceof Error)) {
        return null;
    }

    const message = error.message;

    if (/not found/i.test(message)) {
        return 404;
    }

    if (
        /do not have permission|Only administrators|You can only|account is not active|has been suspended/i.test(
            message
        )
    ) {
        return 403;
    }

    if (/already|reached the limit/i.test(message)) {
        return 409;
    }

    if (
        /must|cannot|can only|is required|are required|at least|at most|Invalid|valid|not currently available|Duplicate|No .* provided|Restore the provider|Unavailable/i.test(
            message
        )
    ) {
        return 400;
    }

    return null;
};

const handleControllerError = (
    res: Parameters<RequestHandler>[1],
    error: unknown,
    fallbackMessage: string,
    duplicateMessage?: string
) => {
    if (duplicateMessage && isDuplicateError(error)) {
        return sendError(res, 409, duplicateMessage);
    }

    const status = getServiceErrorStatus(error);

    if (status !== null) {
        return sendError(res, status, getErrorMessage(error));
    }

    return sendError(res, 500, fallbackMessage);
};

/**
 * Extracts the authenticated user (id + role) from the request.
 * Assumes your auth middleware sets `req.user = { id, role }`.
 * Adjust the path if your setup differs.
 */
const getAuthActor = (req: Parameters<RequestHandler>[0]): ServiceActor | null => {
    const user = (req as {
        user?: { id?: string; role?: ServiceActor["role"] };
    }).user;

    if (!user?.id || !user.role) {
        return null;
    }

    return { id: user.id, role: user.role };
};

/**
 * Optional viewer (public routes may be called while signed out).
 */
const getOptionalViewerId = (req: Parameters<RequestHandler>[0]): string | undefined => {
    const user = (req as { user?: { id?: string } }).user;
    return user?.id;
};

/**
 * Only admins may skip moderation (auto-approve).
 */
const canAutoApprove = (actor: ServiceActor): boolean => actor.role === "admin";

const UNAUTHENTICATED_MESSAGE = "You need to be signed in to do this.";

/* =========================================================
   CREATE SERVICE PROVIDER
   POST /api/services/providers
========================================================= */

/**
 * Creates a provider profile for the signed-in user.
 *
 * Rules:
 * - ownerId always comes from the session, never the body.
 * - New providers wait for admin approval (admins publish instantly).
 */
export const createServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(
                res,
                401,
                "You need to be signed in to create a service provider profile."
            );
        }

        const validation = createServiceProviderValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please review your provider information. Some fields are invalid.",
                validation.error.flatten()
            );
        }

        const provider = await createServiceProviderService(
            { ...validation.data, ownerId: actor.id },
            { actor, autoApprove: canAutoApprove(actor) }
        );

        return sendSuccess(
            res,
            201,
            provider.status === "active"
                ? `${provider.name} is now live on KampoMarket services.`
                : provider.status === "draft"
                    ? `${provider.name} has been saved as a draft.`
                    : `${provider.name} has been submitted to KampoMarket admins for review. You'll be notified once it is approved.`,
            { provider }
        );
    } catch (error) {
        console.error("Create service provider error:", error);

        return handleControllerError(
            res,
            error,
            "Something went wrong while creating your provider profile. Please try again later.",
            "A provider with this name or URL already exists. Please use different details."
        );
    }
};

/* =========================================================
   GET PUBLIC SERVICE PROVIDER BY ID
   GET /api/services/providers/:id
========================================================= */

export const getPublicServiceProviderById: RequestHandler = async (req, res) => {
    try {
        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid. Please provide a valid provider ID.",
                validation.error.flatten()
            );
        }

        const { id } = validation.data;

        const provider = await getPublicServiceProviderDetailsByIdService(id);

        if (!provider) {
            return sendError(
                res,
                404,
                "This provider could not be found or is currently unavailable."
            );
        }

        // Fire-and-forget: a failed counter must never break the page.
        void incrementServiceProviderViewCountService(
            id,
            getOptionalViewerId(req)
        ).catch((error) =>
            console.error("Increment provider view count error:", error)
        );

        return sendSuccess(
            res,
            200,
            "Provider details retrieved successfully.",
            { provider }
        );
    } catch (error) {
        console.error("Get public service provider error:", error);

        return sendError(
            res,
            500,
            "We couldn't load this provider. Please try again later."
        );
    }
};

/* =========================================================
   GET PUBLIC SERVICE PROVIDER BY SLUG
   GET /api/services/providers/slug/:slug
========================================================= */

export const getPublicServiceProviderBySlug: RequestHandler = async (req, res) => {
    try {
        const validation = serviceProviderSlugParamValidator.safeParse(
            req.params
        );

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider URL is invalid. Please check the provider slug.",
                validation.error.flatten()
            );
        }

        const provider = await getPublicServiceProviderDetailsBySlugService(
            validation.data.slug
        );

        if (!provider) {
            return sendError(
                res,
                404,
                "We couldn't find an available provider with that URL."
            );
        }

        void incrementServiceProviderViewCountService(
            provider.id,
            getOptionalViewerId(req)
        ).catch((error) =>
            console.error("Increment provider view count error:", error)
        );

        return sendSuccess(
            res,
            200,
            "Provider details retrieved successfully.",
            { provider }
        );
    } catch (error) {
        console.error("Get public service provider by slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't load this provider. Please try again later."
        );
    }
};

/* =========================================================
   GET SERVICE PROVIDER DETAILS (OWNER / ADMIN)
   GET /api/services/providers/:id/manage
========================================================= */

export const getServiceProviderDetails: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                validation.error.flatten()
            );
        }

        const provider = await getServiceProviderDetailsForActorService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            "Provider details retrieved successfully.",
            { provider }
        );
    } catch (error) {
        console.error("Get service provider details error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load this provider. Please try again later."
        );
    }
};

/* =========================================================
   LIST PUBLIC SERVICE PROVIDERS
   GET /api/services/providers
========================================================= */

export const listPublicServiceProviders: RequestHandler = async (req, res) => {
    try {
        const validation = listPublicServiceProvidersValidator.safeParse(
            req.query
        );

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const result = await getPublicServiceProvidersService(validation.data);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} service provider${total === 1 ? "" : "s"}.`
                : "There are no service providers matching your filters right now.",
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("List public service providers error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the service directory. Please try again later."
        );
    }
};

/* =========================================================
   SEARCH SERVICE PROVIDERS
   GET /api/services/providers/search?search=...
========================================================= */

export const searchServiceProviders: RequestHandler = async (req, res) => {
    try {
        const validation = searchServiceProvidersValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please enter a valid search term.",
                validation.error.flatten()
            );
        }

        const { search, ...filters } = validation.data;

        const result = await searchServiceProvidersService(search, filters);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} provider${total === 1 ? "" : "s"} matching "${search}".`
                : `No providers matched "${search}". Try a different name.`,
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
                search,
            }
        );
    } catch (error) {
        console.error("Search service providers error:", error);

        return handleControllerError(
            res,
            error,
            "Provider search is temporarily unavailable. Please try again later."
        );
    }
};

/* =========================================================
   GET SERVICE PROVIDERS BY CAMPUS
   GET /api/services/providers/campus/:campusId
========================================================= */

export const getServiceProvidersByCampus: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = serviceCampusParamValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The campus ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = listPublicServiceProvidersValidator.safeParse(
            req.query
        );

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                queryValidation.error.flatten()
            );
        }

        const { campusId: _ignored, ...filters } = queryValidation.data;

        const result = await getServiceProvidersByCampusService(
            paramsValidation.data.campusId,
            filters
        );
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} provider${total === 1 ? "" : "s"} on this campus.`
                : "There are no service providers on this campus yet.",
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get service providers by campus error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the providers for this campus."
        );
    }
};

/* =========================================================
   GET SERVICE PROVIDERS BY CATEGORY
   GET /api/services/providers/category/:categoryId
========================================================= */

export const getServiceProvidersByCategory: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = serviceCategoryParamValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = listPublicServiceProvidersValidator.safeParse(
            req.query
        );

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                queryValidation.error.flatten()
            );
        }

        const { categoryId: _ignored, ...filters } = queryValidation.data;

        const result = await getServiceProvidersByCategoryService(
            paramsValidation.data.categoryId,
            filters
        );
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} provider${total === 1 ? "" : "s"} in this category.`
                : "There are no providers in this category yet.",
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get service providers by category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the providers for this category."
        );
    }
};

/* =========================================================
   GET FEATURED SERVICE PROVIDERS
   GET /api/services/providers/featured
========================================================= */

export const getFeaturedServiceProviders: RequestHandler = async (req, res) => {
    try {
        const validation = featuredServiceProvidersQueryValidator.safeParse(
            req.query
        );

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { campusId, limit, minRatingCount } = validation.data;

        const providers = await getFeaturedServiceProvidersService(
            campusId,
            limit,
            minRatingCount
        );

        return sendSuccess(
            res,
            200,
            providers.length > 0
                ? `We found ${providers.length} featured provider${providers.length === 1 ? "" : "s"}.`
                : "There are no featured providers right now.",
            {
                providers,
                count: providers.length,
            }
        );
    } catch (error) {
        console.error("Get featured service providers error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the featured providers. Please try again later."
        );
    }
};

/* =========================================================
   GET LATEST SERVICE PROVIDERS
   GET /api/services/providers/latest
========================================================= */

export const getLatestServiceProviders: RequestHandler = async (req, res) => {
    try {
        const validation = latestServiceProvidersQueryValidator.safeParse(
            req.query
        );

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { campusId, limit } = validation.data;

        const providers = await getLatestServiceProvidersService(campusId, limit);

        return sendSuccess(
            res,
            200,
            providers.length > 0
                ? `We found ${providers.length} new provider${providers.length === 1 ? "" : "s"}.`
                : "There are no new providers right now.",
            {
                providers,
                count: providers.length,
            }
        );
    } catch (error) {
        console.error("Get latest service providers error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the latest providers. Please try again later."
        );
    }
};

/* =========================================================
   GET MY SERVICE PROVIDERS  (OWNER DASHBOARD)
   GET /api/services/providers/mine
========================================================= */

export const getMyServiceProviders: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(
                res,
                401,
                "You need to be signed in to view your provider profiles."
            );
        }

        const validation = listServiceProvidersValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        // ownerId / includeDeleted are never taken from the client here.
        const {
            ownerId: _ownerId,
            includeDeleted: _includeDeleted,
            ...filters
        } = validation.data;

        const result = await getMyServiceProvidersService(actor.id, filters);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `You have ${total} provider profile${total === 1 ? "" : "s"}.`
                : "You haven't created a provider profile yet.",
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get my service providers error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load your provider profiles. Please try again later."
        );
    }
};

/* =========================================================
   LIST ALL SERVICE PROVIDERS  (ADMIN)
   GET /api/services/admin/providers
========================================================= */

export const listServiceProviders: RequestHandler = async (req, res) => {
    try {
        const validation = listServiceProvidersValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const result = await listServiceProvidersService(validation.data);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            "Service providers retrieved successfully.",
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("List service providers error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't retrieve the provider directory. Please try again later."
        );
    }
};

/* =========================================================
   GET PENDING SERVICE PROVIDERS  (ADMIN)
   GET /api/services/admin/providers/pending
========================================================= */

export const getPendingServiceProviders: RequestHandler = async (req, res) => {
    try {
        const validation = listServiceProvidersValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { status: _status, ...filters } = validation.data;

        const result = await getPendingServiceProvidersService(filters);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `You have ${total} provider${total === 1 ? "" : "s"} awaiting review.`
                : "There are no providers awaiting review right now.",
            {
                providers: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get pending service providers error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the pending providers right now. Please try again later."
        );
    }
};

/* =========================================================
   UPDATE SERVICE PROVIDER
   PATCH /api/services/providers/:id
========================================================= */

export const updateServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateServiceProviderValidator.safeParse(
            req.body
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "We couldn't update this provider because some of the information is invalid.",
                bodyValidation.error.flatten()
            );
        }

        const provider = await updateServiceProviderService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data,
            { requireReapproval: true }
        );

        return sendSuccess(
            res,
            200,
            provider.status === "pending"
                ? `${provider.name} has been updated and sent back for review because key details changed.`
                : `${provider.name} has been updated successfully.`,
            { provider }
        );
    } catch (error) {
        console.error("Update service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't save your provider changes. Please try again later."
        );
    }
};

/* =========================================================
   CHANGE SERVICE PROVIDER STATUS
   PATCH /api/services/providers/:id/status
========================================================= */

export const changeServiceProviderStatus: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = changeServiceStatusValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please specify a valid provider status.",
                bodyValidation.error.flatten()
            );
        }

        const { status, reason, autoApprove } = bodyValidation.data;

        const provider = await changeServiceProviderStatusService(
            paramsValidation.data.id,
            status,
            actor,
            {
                reason,
                autoApprove: canAutoApprove(actor) && Boolean(autoApprove),
            }
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} is now ${provider.status}.`,
            { provider }
        );
    } catch (error) {
        console.error("Change service provider status error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't update the provider status. Please try again later."
        );
    }
};

/* =========================================================
   SUBMIT SERVICE PROVIDER FOR REVIEW
   PATCH /api/services/providers/:id/submit
========================================================= */

export const submitServiceProviderForReview: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = submitForReviewValidator.safeParse(
            req.body ?? {}
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Some of the submission details are invalid.",
                bodyValidation.error.flatten()
            );
        }

        const provider = await submitServiceProviderForReviewService(
            paramsValidation.data.id,
            actor,
            {
                autoApprove:
                    canAutoApprove(actor) &&
                    Boolean(bodyValidation.data.autoApprove),
            }
        );

        return sendSuccess(
            res,
            200,
            provider.status === "active"
                ? `${provider.name} is now live on KampoMarket services.`
                : `${provider.name} has been submitted for review.`,
            { provider }
        );
    } catch (error) {
        console.error("Submit service provider for review error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't submit this provider for review. Please try again later."
        );
    }
};

/* =========================================================
   UNPUBLISH SERVICE PROVIDER
   PATCH /api/services/providers/:id/unpublish
========================================================= */

export const unpublishServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                validation.error.flatten()
            );
        }

        const provider = await unpublishServiceProviderService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} has been taken offline. Its services are hidden until you publish it again.`,
            { provider }
        );
    } catch (error) {
        console.error("Unpublish service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't take this provider offline. Please try again later."
        );
    }
};

/* =========================================================
   APPROVE SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/approve
========================================================= */

export const approveServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                validation.error.flatten()
            );
        }

        const provider = await approveServiceProviderService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} has been approved and is now live on KampoMarket.`,
            { provider }
        );
    } catch (error) {
        console.error("Approve service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't approve this provider. Please try again later."
        );
    }
};

/* =========================================================
   REJECT SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/reject
========================================================= */

export const rejectServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = rejectServiceValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a reason for rejecting this provider.",
                bodyValidation.error.flatten()
            );
        }

        const provider = await rejectServiceProviderService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} has been rejected. The owner will be notified.`,
            { provider }
        );
    } catch (error) {
        console.error("Reject service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't reject this provider. Please try again later."
        );
    }
};

/* =========================================================
   SUSPEND SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/suspend
========================================================= */

export const suspendServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = suspendServiceValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a reason for suspending this provider.",
                bodyValidation.error.flatten()
            );
        }

        const provider = await suspendServiceProviderService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} has been suspended. All of its services are now hidden from the public.`,
            { provider }
        );
    } catch (error) {
        console.error("Suspend service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't suspend this provider. Please try again later."
        );
    }
};

/* =========================================================
   REINSTATE SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/reinstate
========================================================= */

export const reinstateServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                validation.error.flatten()
            );
        }

        const provider = await reinstateServiceProviderService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} has been reinstated and is live again.`,
            { provider }
        );
    } catch (error) {
        console.error("Reinstate service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't reinstate this provider. Please try again later."
        );
    }
};

/* =========================================================
   APPROVE SERVICE PROVIDERS IN BULK  (ADMIN)
   POST /api/services/admin/providers/approve-bulk
========================================================= */

export const approveServiceProvidersBulk: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = bulkServiceProviderIdsValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid list of provider IDs.",
                validation.error.flatten()
            );
        }

        const result = await approveServiceProvidersBulkService(
            validation.data.providerIds,
            actor
        );

        return sendSuccess(
            res,
            200,
            result.approved > 0
                ? `${result.approved} provider${result.approved === 1 ? " has" : "s have"} been approved.`
                : "No providers were approved. They may not be pending anymore.",
            result
        );
    } catch (error) {
        console.error("Approve service providers bulk error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't approve these providers. Please try again later."
        );
    }
};

/* =========================================================
   VERIFY SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/verify
========================================================= */

export const verifyServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                validation.error.flatten()
            );
        }

        const provider = await verifyServiceProviderService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} is now a verified provider.`,
            { provider }
        );
    } catch (error) {
        console.error("Verify service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't verify this provider. Please try again later."
        );
    }
};

/* =========================================================
   UNVERIFY SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/unverify
========================================================= */

export const unverifyServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = unverifyServiceProviderValidator.safeParse(
            req.body ?? {}
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Some of the details provided are invalid.",
                bodyValidation.error.flatten()
            );
        }

        const provider = await unverifyServiceProviderService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `The verified badge has been removed from ${provider.name}.`,
            { provider }
        );
    } catch (error) {
        console.error("Unverify service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't remove the verified badge. Please try again later."
        );
    }
};

/* =========================================================
   DELETE SERVICE PROVIDER (SOFT DELETE)
   DELETE /api/services/providers/:id
========================================================= */

export const deleteServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = deleteServiceValidator.safeParse(req.body ?? {});

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Some of the details provided are invalid.",
                bodyValidation.error.flatten()
            );
        }

        const provider = await deleteServiceProviderService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} and all of its services have been removed.`,
            { provider }
        );
    } catch (error) {
        console.error("Delete service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't delete this provider. Please try again later."
        );
    }
};

/* =========================================================
   RESTORE SERVICE PROVIDER  (ADMIN)
   PATCH /api/services/admin/providers/:id/restore
========================================================= */

export const restoreServiceProvider: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                validation.error.flatten()
            );
        }

        const provider = await restoreServiceProviderService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            `${provider.name} has been restored and is waiting for review. Its services stay removed until they are restored too.`,
            { provider }
        );
    } catch (error) {
        console.error("Restore service provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't restore this provider. Please try again later."
        );
    }
};

/* =========================================================
   CHECK SERVICE PROVIDER EXISTENCE
   GET /api/services/providers/:id/exists
========================================================= */

export const checkServiceProviderExists: RequestHandler = async (req, res) => {
    try {
        const validation = serviceProviderIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid provider ID.",
                validation.error.flatten()
            );
        }

        const exists = await serviceProviderExistsService(validation.data.id);

        return sendSuccess(
            res,
            200,
            exists
                ? "The requested provider exists."
                : "No provider exists with the provided ID.",
            { exists }
        );
    } catch (error) {
        console.error("Check service provider existence error:", error);

        return sendError(
            res,
            500,
            "Unable to verify provider existence at this time."
        );
    }
};

/* =========================================================
   CREATE SERVICE
   POST /api/services
========================================================= */

/**
 * Creates a service under one of the signed-in user's providers.
 *
 * Rules:
 * - The campus is inherited from the provider.
 * - New services wait for admin approval (admins publish instantly,
 *   as long as the provider is already active).
 */
export const createService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(
                res,
                401,
                "You need to be signed in to add a service."
            );
        }

        const validation = createServiceValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please review your service information. Some fields are invalid.",
                validation.error.flatten()
            );
        }

        const { images, ...payload } = validation.data;

        const service = await createServiceService(payload, images, {
            actor,
            autoApprove: canAutoApprove(actor),
        });

        return sendSuccess(
            res,
            201,
            service.status === "active"
                ? `${service.title} is now live on KampoMarket services.`
                : service.status === "draft"
                    ? `${service.title} has been saved as a draft.`
                    : `${service.title} has been submitted for review. You'll be notified once it is approved.`,
            { service }
        );
    } catch (error) {
        console.error("Create service error:", error);

        return handleControllerError(
            res,
            error,
            "Something went wrong while creating this service. Please try again later."
        );
    }
};

/* =========================================================
   GET PUBLIC SERVICE BY ID
   GET /api/services/:id
========================================================= */

export const getPublicServiceById: RequestHandler = async (req, res) => {
    try {
        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid. Please provide a valid service ID.",
                validation.error.flatten()
            );
        }

        const service = await getPublicServiceDetailsByIdService(
            validation.data.id
        );

        if (!service) {
            return sendError(
                res,
                404,
                "This service could not be found or is currently unavailable."
            );
        }

        return sendSuccess(
            res,
            200,
            "Service details retrieved successfully.",
            { service }
        );
    } catch (error) {
        console.error("Get public service error:", error);

        return sendError(
            res,
            500,
            "We couldn't load this service. Please try again later."
        );
    }
};

/* =========================================================
   GET SERVICE DETAILS (OWNER / ADMIN)
   GET /api/services/:id/manage
========================================================= */

export const getServiceDetails: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const service = await getServiceDetailsForActorService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            "Service details retrieved successfully.",
            { service }
        );
    } catch (error) {
        console.error("Get service details error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load this service. Please try again later."
        );
    }
};

/* =========================================================
   LIST PUBLIC SERVICES
   GET /api/services
========================================================= */

export const listPublicServices: RequestHandler = async (req, res) => {
    try {
        const validation = listPublicServicesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const result = await getPublicServicesService(validation.data);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} service${total === 1 ? "" : "s"} on KampoMarket.`
                : "There are no services matching your filters right now.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("List public services error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the services. Please try again later."
        );
    }
};

/* =========================================================
   SEARCH SERVICES
   GET /api/services/search?search=...
========================================================= */

export const searchServices: RequestHandler = async (req, res) => {
    try {
        const validation = searchServicesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please enter a valid search term.",
                validation.error.flatten()
            );
        }

        const { search, ...filters } = validation.data;

        const result = await searchServicesService(search, filters);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} service${total === 1 ? "" : "s"} matching "${search}".`
                : `No services matched "${search}". Try a different search term.`,
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
                search,
            }
        );
    } catch (error) {
        console.error("Search services error:", error);

        return handleControllerError(
            res,
            error,
            "Service search is temporarily unavailable. Please try again later."
        );
    }
};

/* =========================================================
   GET SERVICES BY CAMPUS
   GET /api/services/campus/:campusId
========================================================= */

export const getServicesByCampus: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = serviceCampusParamValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The campus ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = listPublicServicesValidator.safeParse(req.query);

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                queryValidation.error.flatten()
            );
        }

        const { campusId: _ignored, ...filters } = queryValidation.data;

        const result = await getServicesByCampusService(
            paramsValidation.data.campusId,
            filters
        );
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} service${total === 1 ? "" : "s"} on this campus.`
                : "There are no services on this campus yet.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get services by campus error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the services for this campus."
        );
    }
};

/* =========================================================
   GET SERVICES BY CATEGORY
   GET /api/services/category/:categoryId
========================================================= */

export const getServicesByCategory: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = serviceCategoryParamValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = listPublicServicesValidator.safeParse(req.query);

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                queryValidation.error.flatten()
            );
        }

        const { categoryId: _ignored, ...filters } = queryValidation.data;

        const result = await getServicesByCategoryService(
            paramsValidation.data.categoryId,
            filters
        );
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} service${total === 1 ? "" : "s"} in this category.`
                : "There are no services in this category yet.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get services by category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the services for this category."
        );
    }
};

/* =========================================================
   GET SERVICES BY PROVIDER
   GET /api/services/providers/:id/services
========================================================= */

export const getServicesByProvider: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = serviceProviderIdValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The provider ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = listPublicServicesValidator.safeParse(req.query);

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                queryValidation.error.flatten()
            );
        }

        const { providerId: _ignored, ...filters } = queryValidation.data;

        const result = await getServicesByProviderService(
            paramsValidation.data.id,
            filters
        );
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `This provider offers ${total} service${total === 1 ? "" : "s"}.`
                : "This provider has no available services right now.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get services by provider error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the services for this provider."
        );
    }
};

/* =========================================================
   GET LATEST SERVICES
   GET /api/services/latest
========================================================= */

export const getLatestServices: RequestHandler = async (req, res) => {
    try {
        const validation = serviceCarouselQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { campusId, limit } = validation.data;

        const services = await getLatestServicesService(campusId, limit);

        return sendSuccess(
            res,
            200,
            services.length > 0
                ? `We found ${services.length} new service${services.length === 1 ? "" : "s"}.`
                : "There are no new services right now.",
            {
                services,
                count: services.length,
            }
        );
    } catch (error) {
        console.error("Get latest services error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the latest services. Please try again later."
        );
    }
};

/* =========================================================
   GET TOP RATED SERVICES
   GET /api/services/top-rated
========================================================= */

export const getTopRatedServices: RequestHandler = async (req, res) => {
    try {
        const validation = serviceCarouselQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { campusId, limit } = validation.data;

        const services = await getTopRatedServicesService(campusId, limit);

        return sendSuccess(
            res,
            200,
            services.length > 0
                ? `We found ${services.length} top-rated service${services.length === 1 ? "" : "s"}.`
                : "There are no top-rated services right now.",
            {
                services,
                count: services.length,
            }
        );
    } catch (error) {
        console.error("Get top rated services error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the top-rated services. Please try again later."
        );
    }
};

/* =========================================================
   GET RELATED SERVICES
   GET /api/services/:id/related
========================================================= */

export const getRelatedServices: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = relatedServicesQueryValidator.safeParse(
            req.query
        );

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                queryValidation.error.flatten()
            );
        }

        const services = await getRelatedServicesService(
            paramsValidation.data.id,
            queryValidation.data.limit
        );

        return sendSuccess(
            res,
            200,
            services.length > 0
                ? `We found ${services.length} related service${services.length === 1 ? "" : "s"}.`
                : "There are no related services right now.",
            {
                services,
                count: services.length,
            }
        );
    } catch (error) {
        console.error("Get related services error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load related services. Please try again later."
        );
    }
};

/* =========================================================
   GET MY SERVICES  (OWNER DASHBOARD)
   GET /api/services/mine
========================================================= */

export const getMyServices: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(
                res,
                401,
                "You need to be signed in to view your services."
            );
        }

        const validation = listServicesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        // ownerId / includeRemoved are never taken from the client here.
        const {
            ownerId: _ownerId,
            includeRemoved: _includeRemoved,
            ...filters
        } = validation.data;

        const result = await getMyServicesService(actor.id, filters);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `You have ${total} service${total === 1 ? "" : "s"}.`
                : "You haven't added any services yet.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get my services error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load your services. Please try again later."
        );
    }
};

/* =========================================================
   LIST ALL SERVICES  (ADMIN)
   GET /api/services/admin/all
========================================================= */

export const listServices: RequestHandler = async (req, res) => {
    try {
        const validation = listServicesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const result = await listServicesService(validation.data);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            "Services retrieved successfully.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("List services error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't retrieve the services. Please try again later."
        );
    }
};

/* =========================================================
   GET PENDING SERVICES  (ADMIN)
   GET /api/services/admin/pending
========================================================= */

export const getPendingServices: RequestHandler = async (req, res) => {
    try {
        const validation = listServicesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { status: _status, ...filters } = validation.data;

        const result = await getPendingServicesService(filters);
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `You have ${total} service${total === 1 ? "" : "s"} awaiting review.`
                : "There are no services awaiting review right now.",
            {
                services: result.data,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get pending services error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't load the pending services right now. Please try again later."
        );
    }
};

/* =========================================================
   UPDATE SERVICE
   PATCH /api/services/:id
========================================================= */

export const updateService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateServiceValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "We couldn't update this service because some of the information is invalid.",
                bodyValidation.error.flatten()
            );
        }

        const service = await updateServiceService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data,
            { requireReapproval: true }
        );

        return sendSuccess(
            res,
            200,
            service.status === "pending"
                ? `${service.title} has been updated and sent back for review because key details changed.`
                : `${service.title} has been updated successfully.`,
            { service }
        );
    } catch (error) {
        console.error("Update service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't save your service changes. Please try again later."
        );
    }
};

/* =========================================================
   UPDATE SERVICE PRICE
   PATCH /api/services/:id/price
========================================================= */

export const updateServicePrice: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateServicePriceValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid price range.",
                bodyValidation.error.flatten()
            );
        }

        const { priceMinKes, priceMaxKes, pricingUnit } = bodyValidation.data;

        const service = await updateServicePriceService(
            paramsValidation.data.id,
            actor,
            {
                priceMinKes: priceMinKes ?? null,
                priceMaxKes: priceMaxKes ?? null,
                pricingUnit,
            }
        );

        return sendSuccess(
            res,
            200,
            `The price of ${service.title} has been updated.`,
            { service }
        );
    } catch (error) {
        console.error("Update service price error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't update the service price. Please try again later."
        );
    }
};

/* =========================================================
   SET SERVICE AVAILABILITY
   PATCH /api/services/:id/availability
========================================================= */

export const setServiceAvailability: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = setServiceAvailabilityValidator.safeParse(
            req.body
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please specify whether the service is available.",
                bodyValidation.error.flatten()
            );
        }

        const { isActive } = bodyValidation.data;

        const service = await setServiceAvailabilityService(
            paramsValidation.data.id,
            actor,
            isActive
        );

        return sendSuccess(
            res,
            200,
            isActive
                ? `${service.title} is available again and visible to customers.`
                : `${service.title} is now marked unavailable and hidden from customers.`,
            { service }
        );
    } catch (error) {
        console.error("Set service availability error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't update the service availability. Please try again later."
        );
    }
};

/* =========================================================
   CHANGE SERVICE STATUS
   PATCH /api/services/:id/status
========================================================= */

export const changeServiceStatus: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = changeServiceStatusValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please specify a valid service status.",
                bodyValidation.error.flatten()
            );
        }

        const { status, reason, autoApprove } = bodyValidation.data;

        const service = await changeServiceStatusService(
            paramsValidation.data.id,
            status,
            actor,
            {
                reason,
                autoApprove: canAutoApprove(actor) && Boolean(autoApprove),
            }
        );

        return sendSuccess(
            res,
            200,
            `${service.title} is now ${service.status}.`,
            { service }
        );
    } catch (error) {
        console.error("Change service status error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't update the service status. Please try again later."
        );
    }
};

/* =========================================================
   SUBMIT SERVICE FOR REVIEW
   PATCH /api/services/:id/submit
========================================================= */

export const submitServiceForReview: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = submitForReviewValidator.safeParse(
            req.body ?? {}
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Some of the submission details are invalid.",
                bodyValidation.error.flatten()
            );
        }

        const service = await submitServiceForReviewService(
            paramsValidation.data.id,
            actor,
            {
                autoApprove:
                    canAutoApprove(actor) &&
                    Boolean(bodyValidation.data.autoApprove),
            }
        );

        return sendSuccess(
            res,
            200,
            service.status === "active"
                ? `${service.title} is now live on KampoMarket services.`
                : `${service.title} has been submitted for review.`,
            { service }
        );
    } catch (error) {
        console.error("Submit service for review error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't submit this service for review. Please try again later."
        );
    }
};

/* =========================================================
   UNPUBLISH SERVICE
   PATCH /api/services/:id/unpublish
========================================================= */

export const unpublishService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const service = await unpublishServiceService(validation.data.id, actor);

        return sendSuccess(
            res,
            200,
            `${service.title} has been taken offline and saved as a draft.`,
            { service }
        );
    } catch (error) {
        console.error("Unpublish service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't take this service offline. Please try again later."
        );
    }
};

/* =========================================================
   APPROVE SERVICE  (ADMIN)
   PATCH /api/services/admin/:id/approve
========================================================= */

export const approveService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const service = await approveServiceService(validation.data.id, actor);

        return sendSuccess(
            res,
            200,
            `${service.title} has been approved and is now live on KampoMarket.`,
            { service }
        );
    } catch (error) {
        console.error("Approve service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't approve this service. Please try again later."
        );
    }
};

/* =========================================================
   REJECT SERVICE  (ADMIN)
   PATCH /api/services/admin/:id/reject
========================================================= */

export const rejectService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = rejectServiceValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a reason for rejecting this service.",
                bodyValidation.error.flatten()
            );
        }

        const service = await rejectServiceService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `${service.title} has been rejected. The owner will be notified.`,
            { service }
        );
    } catch (error) {
        console.error("Reject service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't reject this service. Please try again later."
        );
    }
};

/* =========================================================
   SUSPEND SERVICE  (ADMIN)
   PATCH /api/services/admin/:id/suspend
========================================================= */

export const suspendService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = suspendServiceValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a reason for suspending this service.",
                bodyValidation.error.flatten()
            );
        }

        const service = await suspendServiceService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `${service.title} has been suspended and is hidden from the public.`,
            { service }
        );
    } catch (error) {
        console.error("Suspend service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't suspend this service. Please try again later."
        );
    }
};

/* =========================================================
   REINSTATE SERVICE  (ADMIN)
   PATCH /api/services/admin/:id/reinstate
========================================================= */

export const reinstateService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const service = await reinstateServiceService(validation.data.id, actor);

        return sendSuccess(
            res,
            200,
            `${service.title} has been reinstated and is live again.`,
            { service }
        );
    } catch (error) {
        console.error("Reinstate service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't reinstate this service. Please try again later."
        );
    }
};

/* =========================================================
   APPROVE SERVICES IN BULK  (ADMIN)
   POST /api/services/admin/approve-bulk
========================================================= */

export const approveServicesBulk: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = bulkServiceIdsValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid list of service IDs.",
                validation.error.flatten()
            );
        }

        const result = await approveServicesBulkService(
            validation.data.serviceIds,
            actor
        );

        return sendSuccess(
            res,
            200,
            result.approved > 0
                ? `${result.approved} service${result.approved === 1 ? " has" : "s have"} been approved.`
                : "No services were approved. They may not be pending, or their provider may not be active yet.",
            result
        );
    } catch (error) {
        console.error("Approve services bulk error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't approve these services. Please try again later."
        );
    }
};

/* =========================================================
   DELETE SERVICE (SOFT DELETE)
   DELETE /api/services/:id
========================================================= */

export const deleteService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = deleteServiceValidator.safeParse(req.body ?? {});

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Some of the details provided are invalid.",
                bodyValidation.error.flatten()
            );
        }

        const service = await deleteServiceService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.reason
        );

        return sendSuccess(
            res,
            200,
            `${service.title} has been removed.`,
            { service }
        );
    } catch (error) {
        console.error("Delete service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't delete this service. Please try again later."
        );
    }
};

/* =========================================================
   RESTORE SERVICE  (ADMIN)
   PATCH /api/services/admin/:id/restore
========================================================= */

export const restoreService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const service = await restoreServiceService(validation.data.id, actor);

        return sendSuccess(
            res,
            200,
            `${service.title} has been restored and is waiting for review.`,
            { service }
        );
    } catch (error) {
        console.error("Restore service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't restore this service. Please try again later."
        );
    }
};

/* =========================================================
   PERMANENTLY DELETE SERVICE  (ADMIN)
   DELETE /api/services/admin/:id/permanent
========================================================= */

/**
 * Returns the image URLs so the caller (or a storage job) can also
 * delete the files from Cloudinary / S3.
 */
export const permanentlyDeleteService: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const { service, imageUrls } = await permanentlyDeleteServiceService(
            validation.data.id,
            actor
        );

        return sendSuccess(
            res,
            200,
            `${service.title} has been permanently deleted.`,
            { service, imageUrls }
        );
    } catch (error) {
        console.error("Permanently delete service error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't permanently delete this service. Please try again later."
        );
    }
};

/* =========================================================
   CHECK SERVICE EXISTENCE
   GET /api/services/:id/exists
========================================================= */

export const checkServiceExists: RequestHandler = async (req, res) => {
    try {
        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid service ID.",
                validation.error.flatten()
            );
        }

        const exists = await serviceExistsService(validation.data.id);

        return sendSuccess(
            res,
            200,
            exists
                ? "The requested service exists."
                : "No service exists with the provided ID.",
            { exists }
        );
    } catch (error) {
        console.error("Check service existence error:", error);

        return sendError(
            res,
            500,
            "Unable to verify service existence at this time."
        );
    }
};

/* =========================================================
   GET SERVICE IMAGES
   GET /api/services/:id/images
========================================================= */

export const getServiceImages: RequestHandler = async (req, res) => {
    try {
        const validation = serviceIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                validation.error.flatten()
            );
        }

        const service = await getPublicServiceDetailsByIdService(
            validation.data.id
        );

        if (!service) {
            return sendError(
                res,
                404,
                "This service could not be found or is currently unavailable."
            );
        }

        const images = await getServiceImagesService(validation.data.id);

        return sendSuccess(
            res,
            200,
            images.length > 0
                ? `We found ${images.length} image${images.length === 1 ? "" : "s"} for this service.`
                : "This service has no images yet.",
            {
                images,
                count: images.length,
            }
        );
    } catch (error) {
        console.error("Get service images error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the service images. Please try again later."
        );
    }
};

/* =========================================================
   ADD SERVICE IMAGES
   POST /api/services/:id/images
========================================================= */

export const addServiceImages: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = addServiceImagesValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please review the images. Some of the information is invalid.",
                bodyValidation.error.flatten()
            );
        }

        const images = await addServiceImagesService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.images
        );

        return sendSuccess(
            res,
            201,
            `${bodyValidation.data.images.length} image${bodyValidation.data.images.length === 1 ? " has" : "s have"} been added to this service.`,
            {
                images,
                count: images.length,
            }
        );
    } catch (error) {
        console.error("Add service images error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't add the images. Please try again later."
        );
    }
};

/* =========================================================
   REMOVE SERVICE IMAGE
   DELETE /api/services/:id/images/:imageId
========================================================= */

/**
 * Returns the removed image so the caller can also delete the
 * file from storage.
 */
export const removeServiceImage: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceImageParamsValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service or image ID is invalid.",
                validation.error.flatten()
            );
        }

        const image = await removeServiceImageService(
            validation.data.id,
            validation.data.imageId,
            actor
        );

        return sendSuccess(
            res,
            200,
            "The image has been removed from this service.",
            { image }
        );
    } catch (error) {
        console.error("Remove service image error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't remove this image. Please try again later."
        );
    }
};

/* =========================================================
   SET SERVICE COVER IMAGE
   PATCH /api/services/:id/images/:imageId/cover
========================================================= */

export const setServiceCoverImage: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const validation = serviceImageParamsValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The service or image ID is invalid.",
                validation.error.flatten()
            );
        }

        const images = await setServiceCoverImageService(
            validation.data.id,
            validation.data.imageId,
            actor
        );

        return sendSuccess(
            res,
            200,
            "The cover image has been updated.",
            {
                images,
                count: images.length,
            }
        );
    } catch (error) {
        console.error("Set service cover image error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't update the cover image. Please try again later."
        );
    }
};

/* =========================================================
   REORDER SERVICE IMAGES
   PATCH /api/services/:id/images/reorder
========================================================= */

export const reorderServiceImages: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(res, 401, UNAUTHENTICATED_MESSAGE);
        }

        const paramsValidation = serviceIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The service ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = reorderServiceImagesValidator.safeParse(
            req.body
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please review the image order. Some of the information is invalid.",
                bodyValidation.error.flatten()
            );
        }

        const images = await reorderServiceImagesService(
            paramsValidation.data.id,
            actor,
            bodyValidation.data.items
        );

        return sendSuccess(
            res,
            200,
            "The image order has been updated successfully.",
            {
                images,
                count: images.length,
            }
        );
    } catch (error) {
        console.error("Reorder service images error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't save the new image order. Please try again later."
        );
    }
};

/* =========================================================
   GET SERVICE PROVIDER STATISTICS  (ADMIN)
   GET /api/services/admin/providers/stats
========================================================= */

export const getServiceProviderStats: RequestHandler = async (req, res) => {
    try {
        const validation = serviceStatsQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const stats = await getServiceProviderStatsService(
            validation.data.campusId
        );

        return sendSuccess(
            res,
            200,
            "Provider statistics retrieved successfully.",
            { stats }
        );
    } catch (error) {
        console.error("Get service provider statistics error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve provider statistics at this time."
        );
    }
};

/* =========================================================
   GET SERVICE STATISTICS  (ADMIN)
   GET /api/services/admin/stats
========================================================= */

export const getServiceStats: RequestHandler = async (req, res) => {
    try {
        const validation = serviceStatsQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const stats = await getServiceStatsService(validation.data.campusId);

        return sendSuccess(
            res,
            200,
            "Service statistics retrieved successfully.",
            { stats }
        );
    } catch (error) {
        console.error("Get service statistics error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve service statistics at this time."
        );
    }
};

/* =========================================================
   GET MY SERVICE STATISTICS  (OWNER DASHBOARD)
   GET /api/services/mine/stats
========================================================= */

export const getMyServiceStats: RequestHandler = async (req, res) => {
    try {
        const actor = getAuthActor(req);

        if (!actor) {
            return sendError(
                res,
                401,
                "You need to be signed in to view your statistics."
            );
        }

        const stats = await getOwnerServiceStatsService(actor.id);

        return sendSuccess(
            res,
            200,
            "Your service statistics retrieved successfully.",
            { stats }
        );
    } catch (error) {
        console.error("Get my service statistics error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve your statistics at this time."
        );
    }
};

/* =========================================================
   GET PENDING COUNTS  (ADMIN BADGE)
   GET /api/services/admin/pending/count
========================================================= */

export const getPendingServiceCounts: RequestHandler = async (_req, res) => {
    try {
        const [providers, services] = await Promise.all([
            countPendingServiceProvidersService(),
            countPendingServicesService(),
        ]);

        return sendSuccess(
            res,
            200,
            "Pending counts retrieved successfully.",
            {
                providers,
                services,
                total: providers + services,
            }
        );
    } catch (error) {
        console.error("Get pending service counts error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the pending counts."
        );
    }
};

/* =========================================================
   GET SERVICE PRICE RANGE
   GET /api/services/price-range
========================================================= */

export const getServicePriceRange: RequestHandler = async (req, res) => {
    try {
        const validation = servicePriceRangeQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const range = await getServicePriceRangeService(validation.data);

        return sendSuccess(
            res,
            200,
            "Service price range retrieved successfully.",
            { range }
        );
    } catch (error) {
        console.error("Get service price range error:", error);

        return handleControllerError(
            res,
            error,
            "Unable to retrieve the service price range."
        );
    }
};

/* =========================================================
   GET SERVICE COUNTS BY CATEGORY
   GET /api/services/category-counts
========================================================= */

export const getServiceCategoryCounts: RequestHandler = async (req, res) => {
    try {
        const validation = serviceCategoryCountsQueryValidator.safeParse(
            req.query
        );

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const counts = await getServiceCountsByCategoryService(
            validation.data.campusId
        );

        return sendSuccess(
            res,
            200,
            "Service counts by category retrieved successfully.",
            {
                counts,
                count: counts.length,
            }
        );
    } catch (error) {
        console.error("Get service category counts error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the service counts by category."
        );
    }
};