import type { RequestHandler } from "express";

import {
    createCategoryService,
    generateCategorySlugService,
    getCategoryByIdService,
    getActiveCategoryByIdService,
    getCategoryWithRelationsByIdService,
    getCategoryBySlugService,
    getActiveCategoryBySlugService,
    getCategoryWithRelationsBySlugService,
    getCategoryByNameService,
    listCategoriesService,
    getActiveCategoriesService,
    getInactiveCategoriesService,
    searchCategoriesService,
    getCategoriesByTypeService,
    getRootCategoriesService,
    getChildCategoriesService,
    getCategoryTreeService,
    getCategoryBreadcrumbService,
    getCategoryDescendantIdsService,
    getCategoryAndDescendantIdsService,
    updateCategoryService,
    moveCategoryService,
    reorderCategoriesService,
    activateCategoryService,
    deactivateCategoryService,
    deleteCategoryService,
    categoryExistsService,
    categorySlugExistsService,
    getCategoryUsageService,
    countCategoriesService,
    countActiveCategoriesService,
    countInactiveCategoriesService,
    countRootCategoriesService,
    getCategoryStatsService,
    getCategoryTypesService,
} from "./categories.service";

import {
    createCategoryValidator,
    updateCategoryValidator,
    categoryIdValidator,
    categorySlugParamValidator,
    categoryNameParamValidator,
    categoryTypeParamValidator,
    listCategoriesValidator,
    searchCategoriesValidator,
    categoryRootsQueryValidator,
    categoryTreeQueryValidator,
    categoryRelationsQueryValidator,
    moveCategoryValidator,
    reorderCategoriesValidator,
    updateCategoryStatusValidator,
    deactivateCategoryValidator,
} from "../../validators/categories.validator";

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
 * Maps the business-rule errors thrown by the category
 * service to the right HTTP status.
 *
 * - "... not found"                       -> 404
 * - "already exists / already using"      -> 409
 * - "... in use ..."                      -> 409
 * - invalid parent, depth, empty input    -> 400
 *
 * Returns null for unexpected errors (handled as 500).
 */
const getServiceErrorStatus = (error: unknown): number | null => {
    if (!(error instanceof Error)) {
        return null;
    }

    const message = error.message;

    if (/not found/i.test(message)) {
        return 404;
    }

    if (/already exists|already using|in use/i.test(message)) {
        return 409;
    }

    if (
        /own parent|must match|descendants|levels deep|is required|cannot be empty|No category information|No categories provided/i.test(
            message
        )
    ) {
        return 400;
    }

    return null;
};

/**
 * Shared catch-block handler.
 *
 * 1. Database unique violation  -> 409 (duplicateMessage)
 * 2. Known service rule errors  -> 400 / 404 / 409 (service message)
 * 3. Anything else              -> 500 (fallbackMessage)
 */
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

/* =========================================================
   CREATE CATEGORY
   POST /api/categories
========================================================= */

export const createCategory: RequestHandler = async (req, res) => {
    try {
        const validation = createCategoryValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please review the category information. Some fields are invalid.",
                validation.error.flatten()
            );
        }

        const categoryData = validation.data;

        // Slug is optional on the request. Generate a unique one from the name.
        const slug =
            categoryData.slug ??
            (await generateCategorySlugService(categoryData.name));

        const category = await createCategoryService({
            ...categoryData,
            slug,
        });

        if (!category) {
            return sendError(
                res,
                400,
                "We could not create this category. Please review the information and try again."
            );
        }

        return sendSuccess(
            res,
            201,
            `${category.name} has been successfully added to KampoMarket categories.`,
            { category }
        );
    } catch (error) {
        console.error("Create category error:", error);

        return handleControllerError(
            res,
            error,
            "Something went wrong while creating this category. Please try again later.",
            "A category with this URL slug already exists. Please use different details."
        );
    }
};

/* =========================================================
   GET CATEGORY BY ID
   GET /api/categories/:id
========================================================= */

export const getCategoryById: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid. Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const { id } = validation.data;

        const category = await getCategoryByIdService(id);

        if (!category) {
            return sendError(
                res,
                404,
                "We couldn't find a category matching the provided ID."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category information retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get category by ID error:", error);

        return sendError(
            res,
            500,
            "We encountered a problem retrieving this category. Please try again."
        );
    }
};

/* =========================================================
   GET ACTIVE CATEGORY BY ID
   GET /api/categories/active/:id
========================================================= */

export const getActiveCategoryById: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category ID is not valid.",
                validation.error.flatten()
            );
        }

        const category = await getActiveCategoryByIdService(validation.data.id);

        if (!category) {
            return sendError(
                res,
                404,
                "This category could not be found or is currently unavailable."
            );
        }

        return sendSuccess(
            res,
            200,
            "Active category retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get active category error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the requested category at this time."
        );
    }
};

/* =========================================================
   GET CATEGORY WITH PARENT & CHILDREN BY ID
   GET /api/categories/:id/details?activeOnly=true
========================================================= */

export const getCategoryWithRelationsById: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = categoryIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = categoryRelationsQueryValidator.safeParse(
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

        const category = await getCategoryWithRelationsByIdService(
            paramsValidation.data.id,
            queryValidation.data.activeOnly
        );

        if (!category) {
            return sendError(
                res,
                404,
                "We couldn't find a category matching the provided ID."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category details retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get category with relations error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the category details. Please try again."
        );
    }
};

/* =========================================================
   GET ACTIVE CATEGORY WITH PARENT & CHILDREN BY ID
   GET /api/categories/active/:id/details
   (public — hides inactive categories and children)
========================================================= */

export const getActiveCategoryWithRelationsById: RequestHandler = async (
    req,
    res
) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid.",
                validation.error.flatten()
            );
        }

        const category = await getCategoryWithRelationsByIdService(
            validation.data.id,
            true
        );

        if (!category) {
            return sendError(
                res,
                404,
                "This category could not be found or is currently unavailable."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category details retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get active category with relations error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the category details. Please try again."
        );
    }
};

/* =========================================================
   GET CATEGORY BY SLUG
   GET /api/categories/slug/:slug
========================================================= */

export const getCategoryBySlug: RequestHandler = async (req, res) => {
    try {
        const validation = categorySlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category URL is invalid. Please check the category slug.",
                validation.error.flatten()
            );
        }

        const category = await getCategoryBySlugService(validation.data.slug);

        if (!category) {
            return sendError(
                res,
                404,
                "We couldn't find a category with that URL."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category details retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get category by slug error:", error);

        return sendError(
            res,
            500,
            "An error occurred while retrieving category information."
        );
    }
};

/* =========================================================
   GET ACTIVE CATEGORY BY SLUG
   GET /api/categories/active/slug/:slug
========================================================= */

export const getActiveCategoryBySlug: RequestHandler = async (req, res) => {
    try {
        const validation = categorySlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category URL.",
                validation.error.flatten()
            );
        }

        const category = await getActiveCategoryBySlugService(
            validation.data.slug
        );

        if (!category) {
            return sendError(
                res,
                404,
                "This category is unavailable or has not been activated yet."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category page loaded successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get active category by slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't load this category. Please try again later."
        );
    }
};

/* =========================================================
   GET CATEGORY WITH PARENT & CHILDREN BY SLUG
   GET /api/categories/slug/:slug/details?activeOnly=true
========================================================= */

export const getCategoryWithRelationsBySlug: RequestHandler = async (
    req,
    res
) => {
    try {
        const paramsValidation = categorySlugParamValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category URL is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = categoryRelationsQueryValidator.safeParse(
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

        const category = await getCategoryWithRelationsBySlugService(
            paramsValidation.data.slug,
            queryValidation.data.activeOnly
        );

        if (!category) {
            return sendError(
                res,
                404,
                "We couldn't find a category with that URL."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category details retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get category with relations by slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the category details. Please try again."
        );
    }
};

/* =========================================================
   GET ACTIVE CATEGORY WITH PARENT & CHILDREN BY SLUG
   GET /api/categories/active/slug/:slug/details
   (public — hides inactive categories and children)
========================================================= */

export const getActiveCategoryWithRelationsBySlug: RequestHandler = async (
    req,
    res
) => {
    try {
        const validation = categorySlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category URL is invalid.",
                validation.error.flatten()
            );
        }

        const category = await getCategoryWithRelationsBySlugService(
            validation.data.slug,
            true
        );

        if (!category) {
            return sendError(
                res,
                404,
                "This category is unavailable or has not been activated yet."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category details retrieved successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get active category with relations by slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the category details. Please try again."
        );
    }
};

/* =========================================================
   GET CATEGORY BY NAME
   GET /api/categories/name/:name?type=marketplace
========================================================= */

export const getCategoryByName: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = categoryNameParamValidator.safeParse(
            req.params
        );

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category name.",
                paramsValidation.error.flatten()
            );
        }

        const queryValidation = categoryRootsQueryValidator.safeParse(
            req.query
        );

        if (!queryValidation.success) {
            return sendError(
                res,
                400,
                "The category type provided is invalid.",
                queryValidation.error.flatten()
            );
        }

        const category = await getCategoryByNameService(
            paramsValidation.data.name,
            queryValidation.data.type
        );

        if (!category) {
            return sendError(
                res,
                404,
                "No category was found with the name you provided."
            );
        }

        return sendSuccess(
            res,
            200,
            "Category found successfully.",
            { category }
        );
    } catch (error) {
        console.error("Get category by name error:", error);

        return sendError(
            res,
            500,
            "Unable to search for this category right now."
        );
    }
};

/* =========================================================
   LIST ALL CATEGORIES
   GET /api/categories
========================================================= */

export const listCategories: RequestHandler = async (req, res) => {
    try {
        const validation = listCategoriesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const result = await listCategoriesService(validation.data);

        return sendSuccess(
            res,
            200,
            "Categories retrieved successfully.",
            result
        );
    } catch (error) {
        console.error("List categories error:", error);

        return sendError(
            res,
            500,
            "We couldn't retrieve the category directory. Please try again later."
        );
    }
};

/* =========================================================
   LIST ACTIVE CATEGORIES
   GET /api/categories/active
========================================================= */

export const getActiveCategories: RequestHandler = async (req, res) => {
    try {
        const validation = listCategoriesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        // The status is fixed by this endpoint, so any isActive filter is ignored.
        const { isActive: _ignored, ...filters } = validation.data;

        const result = await getActiveCategoriesService(filters);

        const categories = result.data;
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `Successfully retrieved ${total} active categor${total === 1 ? "y" : "ies"} available on KampoMarket.`
                : "There are currently no active categories available on KampoMarket.",
            {
                categories,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get active categories error:", error);

        return sendError(
            res,
            500,
            "Unable to load active categories at the moment. Please try again later."
        );
    }
};

/* =========================================================
   LIST INACTIVE CATEGORIES
   GET /api/categories/inactive
========================================================= */

export const getInactiveCategories: RequestHandler = async (req, res) => {
    try {
        const validation = listCategoriesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { isActive: _ignored, ...filters } = validation.data;

        const result = await getInactiveCategoriesService(filters);

        const categories = result.data;
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `Successfully retrieved ${total} inactive categor${total === 1 ? "y" : "ies"}.`
                : "There are currently no inactive categories.",
            {
                categories,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get inactive categories error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve inactive category records. Please try again later."
        );
    }
};

/* =========================================================
   SEARCH CATEGORIES
   GET /api/categories/search?search=...&type=...
========================================================= */

export const searchCategories: RequestHandler = async (req, res) => {
    try {
        const validation = searchCategoriesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please enter a valid search term.",
                validation.error.flatten()
            );
        }

        const { search, type, page, limit } = validation.data;

        const result = await searchCategoriesService(search, type, page, limit);

        const categories = result.data;
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} categor${total === 1 ? "y" : "ies"} matching "${search}".`
                : `No categories matched "${search}". Try a different category name.`,
            {
                categories,
                count: total,
                pagination: result.pagination,
                search,
            }
        );
    } catch (error) {
        console.error("Search categories error:", error);

        return sendError(
            res,
            500,
            "Category search is temporarily unavailable. Please try again later."
        );
    }
};

/* =========================================================
   GET CATEGORIES BY TYPE
   GET /api/categories/type/:type
========================================================= */

export const getCategoriesByType: RequestHandler = async (req, res) => {
    try {
        const validation = categoryTypeParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category type.",
                validation.error.flatten()
            );
        }

        const { type } = validation.data;

        const categories = await getCategoriesByTypeService(type);

        return sendSuccess(
            res,
            200,
            categories.length > 0
                ? `We found ${categories.length} ${type.replace("_", " ")} categor${categories.length === 1 ? "y" : "ies"}.`
                : `No ${type.replace("_", " ")} categories are currently available.`,
            {
                type,
                categories,
                count: categories.length,
            }
        );
    } catch (error) {
        console.error("Get categories by type error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve categories for the selected type."
        );
    }
};

/* =========================================================
   GET ROOT CATEGORIES
   GET /api/categories/roots?type=marketplace
========================================================= */

export const getRootCategories: RequestHandler = async (req, res) => {
    try {
        const validation = categoryRootsQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category type provided is invalid.",
                validation.error.flatten()
            );
        }

        const { type } = validation.data;

        const categories = await getRootCategoriesService(type);

        return sendSuccess(
            res,
            200,
            categories.length > 0
                ? `We found ${categories.length} top-level categor${categories.length === 1 ? "y" : "ies"}.`
                : "There are currently no top-level categories available.",
            {
                categories,
                count: categories.length,
                ...(type && { type }),
            }
        );
    } catch (error) {
        console.error("Get root categories error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the top-level categories."
        );
    }
};

/* =========================================================
   GET CHILD CATEGORIES
   GET /api/categories/:id/children
========================================================= */

export const getChildCategories: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const categories = await getChildCategoriesService(validation.data.id);

        return sendSuccess(
            res,
            200,
            categories.length > 0
                ? `We found ${categories.length} subcategor${categories.length === 1 ? "y" : "ies"}.`
                : "This category has no subcategories.",
            {
                categories,
                count: categories.length,
            }
        );
    } catch (error) {
        console.error("Get child categories error:", error);

        return handleControllerError(
            res,
            error,
            "Unable to retrieve the subcategories for this category."
        );
    }
};

/* =========================================================
   GET CATEGORY TREE (PUBLIC — ACTIVE ONLY)
   GET /api/categories/tree?type=marketplace
========================================================= */

export const getCategoryTree: RequestHandler = async (req, res) => {
    try {
        const validation = categoryTreeQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        // Public endpoint: inactive categories are never exposed.
        const tree = await getCategoryTreeService(validation.data.type, false);

        return sendSuccess(
            res,
            200,
            "Category tree retrieved successfully.",
            {
                tree,
                count: tree.length,
            }
        );
    } catch (error) {
        console.error("Get category tree error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the category menu. Please try again later."
        );
    }
};

/* =========================================================
   GET CATEGORY TREE (ADMIN — CAN INCLUDE INACTIVE)
   GET /api/categories/admin/tree?type=...&includeInactive=true
========================================================= */

export const getAdminCategoryTree: RequestHandler = async (req, res) => {
    try {
        const validation = categoryTreeQueryValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the query parameters are invalid.",
                validation.error.flatten()
            );
        }

        const { type, includeInactive } = validation.data;

        const tree = await getCategoryTreeService(type, includeInactive);

        return sendSuccess(
            res,
            200,
            "Category tree retrieved successfully.",
            {
                tree,
                count: tree.length,
            }
        );
    } catch (error) {
        console.error("Get admin category tree error:", error);

        return sendError(
            res,
            500,
            "We couldn't load the category tree. Please try again later."
        );
    }
};

/* =========================================================
   GET CATEGORY BREADCRUMB
   GET /api/categories/:id/breadcrumb
========================================================= */

export const getCategoryBreadcrumb: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const breadcrumb = await getCategoryBreadcrumbService(validation.data.id);

        return sendSuccess(
            res,
            200,
            "Category breadcrumb retrieved successfully.",
            {
                breadcrumb,
                count: breadcrumb.length,
            }
        );
    } catch (error) {
        console.error("Get category breadcrumb error:", error);

        return handleControllerError(
            res,
            error,
            "Unable to retrieve the category path."
        );
    }
};

/* =========================================================
   GET CATEGORY DESCENDANT IDS
   GET /api/categories/:id/descendants
========================================================= */

export const getCategoryDescendantIds: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const ids = await getCategoryDescendantIdsService(validation.data.id);

        return sendSuccess(
            res,
            200,
            ids.length > 0
                ? `We found ${ids.length} descendant categor${ids.length === 1 ? "y" : "ies"}.`
                : "This category has no descendant categories.",
            {
                ids,
                count: ids.length,
            }
        );
    } catch (error) {
        console.error("Get category descendant IDs error:", error);

        return handleControllerError(
            res,
            error,
            "Unable to retrieve the descendant categories."
        );
    }
};

/* =========================================================
   GET CATEGORY AND DESCENDANT IDS
   GET /api/categories/:id/family
========================================================= */

export const getCategoryAndDescendantIds: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const ids = await getCategoryAndDescendantIdsService(validation.data.id);

        return sendSuccess(
            res,
            200,
            "Category and descendant IDs retrieved successfully.",
            {
                ids,
                count: ids.length,
            }
        );
    } catch (error) {
        console.error("Get category and descendant IDs error:", error);

        return handleControllerError(
            res,
            error,
            "Unable to retrieve the category family."
        );
    }
};

/* =========================================================
   UPDATE CATEGORY
   PATCH /api/categories/:id
========================================================= */

export const updateCategory: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = categoryIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateCategoryValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "We couldn't update this category because some of the information is invalid.",
                bodyValidation.error.flatten()
            );
        }

        const { id } = paramsValidation.data;

        const updatedCategory = await updateCategoryService(
            id,
            bodyValidation.data
        );

        if (!updatedCategory) {
            return sendError(
                res,
                404,
                "The category you're trying to update could not be found."
            );
        }

        return sendSuccess(
            res,
            200,
            `${updatedCategory.name} has been updated successfully.`,
            { category: updatedCategory }
        );
    } catch (error) {
        console.error("Update category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't save your category changes. Please try again later.",
            "Another category already uses the URL slug you entered. Please choose a different one."
        );
    }
};

/* =========================================================
   MOVE CATEGORY
   PATCH /api/categories/:id/move
========================================================= */

export const moveCategory: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = categoryIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = moveCategoryValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid parent category (or null to move it to the top level).",
                bodyValidation.error.flatten()
            );
        }

        const { id } = paramsValidation.data;
        const { newParentId } = bodyValidation.data;

        const category = await moveCategoryService(id, newParentId);

        return sendSuccess(
            res,
            200,
            newParentId
                ? `${category.name} has been moved to its new parent category.`
                : `${category.name} is now a top-level category.`,
            { category }
        );
    } catch (error) {
        console.error("Move category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't move this category. Please try again later."
        );
    }
};

/* =========================================================
   REORDER CATEGORIES
   PATCH /api/categories/reorder
========================================================= */

export const reorderCategories: RequestHandler = async (req, res) => {
    try {
        const validation = reorderCategoriesValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please review the category order. Some of the information is invalid.",
                validation.error.flatten()
            );
        }

        const { items } = validation.data;

        await reorderCategoriesService(items);

        return sendSuccess(
            res,
            200,
            `The order of ${items.length} categor${items.length === 1 ? "y" : "ies"} has been updated successfully.`,
            { count: items.length }
        );
    } catch (error) {
        console.error("Reorder categories error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't save the new category order. Please try again later."
        );
    }
};

/* =========================================================
   ACTIVATE CATEGORY
   PATCH /api/categories/:id/activate
========================================================= */

export const activateCategory: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category ID is invalid.",
                validation.error.flatten()
            );
        }

        const category = await activateCategoryService(validation.data.id);

        if (!category) {
            return sendError(
                res,
                404,
                "We couldn't find the category you want to activate."
            );
        }

        return sendSuccess(
            res,
            200,
            `${category.name} is now active on KampoMarket and can be selected by users.`,
            { category }
        );
    } catch (error) {
        console.error("Activate category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't activate this category. Please try again."
        );
    }
};

/* =========================================================
   DEACTIVATE CATEGORY
   PATCH /api/categories/:id/deactivate
   Body (optional): { "cascade": true }
========================================================= */

export const deactivateCategory: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = categoryIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = deactivateCategoryValidator.safeParse(
            req.body ?? {}
        );

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid deactivation request.",
                bodyValidation.error.flatten()
            );
        }

        const { cascade } = bodyValidation.data;

        const category = await deactivateCategoryService(
            paramsValidation.data.id,
            cascade
        );

        if (!category) {
            return sendError(
                res,
                404,
                "We couldn't find the category you want to deactivate."
            );
        }

        return sendSuccess(
            res,
            200,
            cascade
                ? `${category.name} and all of its subcategories have been deactivated. They will no longer appear in the active category directory.`
                : `${category.name} has been deactivated. It will no longer appear in the active category directory.`,
            { category }
        );
    } catch (error) {
        console.error("Deactivate category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't deactivate this category. Please try again."
        );
    }
};

/* =========================================================
   UPDATE CATEGORY STATUS
   PATCH /api/categories/:id/status
========================================================= */

export const updateCategoryStatus: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = categoryIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateCategoryStatusValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please specify a valid category status.",
                bodyValidation.error.flatten()
            );
        }

        const { id } = paramsValidation.data;
        const { isActive } = bodyValidation.data;

        const category = isActive
            ? await activateCategoryService(id)
            : await deactivateCategoryService(id);

        if (!category) {
            return sendError(
                res,
                404,
                "The category whose status you want to change could not be found."
            );
        }

        return sendSuccess(
            res,
            200,
            isActive
                ? `${category.name} has been successfully activated.`
                : `${category.name} has been successfully deactivated.`,
            { category }
        );
    } catch (error) {
        console.error("Update category status error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't update the category status. Please try again later."
        );
    }
};

/* =========================================================
   DELETE CATEGORY
   DELETE /api/categories/:id
========================================================= */

export const deleteCategory: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The category ID provided is invalid.",
                validation.error.flatten()
            );
        }

        const category = await deleteCategoryService(validation.data.id);

        if (!category) {
            return sendError(
                res,
                404,
                "The category you're trying to delete could not be found."
            );
        }

        return sendSuccess(
            res,
            200,
            `${category.name} has been permanently deleted.`,
            { category }
        );
    } catch (error) {
        console.error("Delete category error:", error);

        return handleControllerError(
            res,
            error,
            "We couldn't delete this category. Please try again later."
        );
    }
};

/* =========================================================
   CHECK CATEGORY EXISTENCE
   GET /api/categories/:id/exists
========================================================= */

export const checkCategoryExists: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const exists = await categoryExistsService(validation.data.id);

        return sendSuccess(
            res,
            200,
            exists
                ? "The requested category exists."
                : "No category exists with the provided ID.",
            { exists }
        );
    } catch (error) {
        console.error("Check category existence error:", error);

        return sendError(
            res,
            500,
            "Unable to verify category existence at this time."
        );
    }
};

/* =========================================================
   CHECK CATEGORY SLUG
   GET /api/categories/check-slug/:slug
========================================================= */

export const checkCategorySlug: RequestHandler = async (req, res) => {
    try {
        const validation = categorySlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category URL slug.",
                validation.error.flatten()
            );
        }

        const exists = await categorySlugExistsService(validation.data.slug);

        return sendSuccess(
            res,
            200,
            exists
                ? "This category URL is already in use. Please choose another."
                : "Great! This category URL is available.",
            {
                slug: validation.data.slug,
                exists,
                available: !exists,
            }
        );
    } catch (error) {
        console.error("Check category slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't check the availability of this category URL."
        );
    }
};

/* =========================================================
   GET CATEGORY USAGE
   GET /api/categories/:id/usage
========================================================= */

export const getCategoryUsage: RequestHandler = async (req, res) => {
    try {
        const validation = categoryIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid category ID.",
                validation.error.flatten()
            );
        }

        const { id } = validation.data;

        const exists = await categoryExistsService(id);

        if (!exists) {
            return sendError(
                res,
                404,
                "We couldn't find a category matching the provided ID."
            );
        }

        const usage = await getCategoryUsageService(id);

        return sendSuccess(
            res,
            200,
            usage.total > 0
                ? "This category is currently in use."
                : "This category is not in use and can be safely deleted.",
            {
                usage,
                canDelete: usage.total === 0,
            }
        );
    } catch (error) {
        console.error("Get category usage error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the category usage at this time."
        );
    }
};

/* =========================================================
   GET CATEGORY STATISTICS
   GET /api/categories/stats
========================================================= */

export const getCategoryStats: RequestHandler = async (_req, res) => {
    try {
        const stats = await getCategoryStatsService();

        return sendSuccess(
            res,
            200,
            "Category statistics retrieved successfully.",
            { stats }
        );
    } catch (error) {
        console.error("Get category statistics error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve category statistics at this time."
        );
    }
};

/* =========================================================
   COUNT ALL CATEGORIES
   GET /api/categories/count
========================================================= */

export const getCategoryCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countCategoriesService();

        return sendSuccess(
            res,
            200,
            "Total category count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get category count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the total category count."
        );
    }
};

/* =========================================================
   COUNT ACTIVE CATEGORIES
   GET /api/categories/count/active
========================================================= */

export const getActiveCategoryCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countActiveCategoriesService();

        return sendSuccess(
            res,
            200,
            "Active category count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get active category count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the active category count."
        );
    }
};

/* =========================================================
   COUNT INACTIVE CATEGORIES
   GET /api/categories/count/inactive
========================================================= */

export const getInactiveCategoryCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countInactiveCategoriesService();

        return sendSuccess(
            res,
            200,
            "Inactive category count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get inactive category count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the inactive category count."
        );
    }
};

/* =========================================================
   COUNT ROOT CATEGORIES
   GET /api/categories/count/roots
========================================================= */

export const getRootCategoryCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countRootCategoriesService();

        return sendSuccess(
            res,
            200,
            "Top-level category count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get root category count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the top-level category count."
        );
    }
};

/* =========================================================
   GET ALL CATEGORY TYPES
   GET /api/categories/types
========================================================= */

export const getCategoryTypes: RequestHandler = async (_req, res) => {
    try {
        const types = await getCategoryTypesService();

        return sendSuccess(
            res,
            200,
            "Category types retrieved successfully.",
            {
                types,
                count: types.length,
            }
        );
    } catch (error) {
        console.error("Get category types error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the available category types."
        );
    }
};