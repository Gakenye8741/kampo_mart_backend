
import type { RequestHandler } from "express";

import {
    createCampusService,
    getCampusByIdService,
    getActiveCampusByIdService,
    getCampusBySlugService,
    getActiveCampusBySlugService,
    getCampusByNameService,
    listCampusesService,
    getActiveCampusesService,
    getInactiveCampusesService,
    searchCampusesService,
    getCampusesByCountyService,
    getCampusesByTownService,
    updateCampusService,
    activateCampusService,
    deactivateCampusService,
    deleteCampusService,
    campusExistsService,
    campusSlugExistsService,
    countCampusesService,
    countActiveCampusesService,
    countInactiveCampusesService,
    getCampusStatsService,
    getCampusCountiesService,
    getCampusTownsService,
} from "./campus.service";

import {
    createCampusValidator,
    updateCampusValidator,
    campusIdValidator,
    campusSlugParamValidator,
    campusNameParamValidator,
    listCampusesValidator,
    searchCampusesValidator,
    campusCountyValidator,
    campusTownValidator,
    updateCampusStatusValidator,
} from "../../validators/campus.validator";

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

/* =========================================================
   CREATE CAMPUS
   POST /api/campuses
========================================================= */

export const createCampus: RequestHandler = async (req, res) => {
    try {
        const validation = createCampusValidator.safeParse(req.body);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please review the campus information. Some fields are invalid.",
                validation.error.flatten()
            );
        }

        const campusData = validation.data;

        const campus = await createCampusService(campusData);

        if (!campus) {
            return sendError(
                res,
                400,
                "We could not create this campus. Please review the information and try again."
            );
        }

        return sendSuccess(
            res,
            201,
            `Congratulations! ${campus.name} has been successfully registered on KampoMarket.`,
            { campus }
        );
    } catch (error) {
        console.error("Create campus error:", error);

        if (isDuplicateError(error)) {
            return sendError(
                res,
                409,
                "A campus with this name or URL slug already exists. Please use different details."
            );
        }

        return sendError(
            res,
            500,
            "Something went wrong while registering this campus. Please try again later."
        );
    }
};

/* =========================================================
   GET CAMPUS BY ID
   GET /api/campuses/:id
========================================================= */

export const getCampusById: RequestHandler = async (req, res) => {
    try {
        const validation = campusIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The campus ID provided is invalid. Please provide a valid campus ID.",
                validation.error.flatten()
            );
        }

        const { id } = validation.data;

        const campus = await getCampusByIdService(id);

        if (!campus) {
            return sendError(
                res,
                404,
                "We couldn't find a campus matching the provided ID."
            );
        }

        return sendSuccess(
            res,
            200,
            "Campus information retrieved successfully.",
            { campus }
        );
    } catch (error) {
        console.error("Get campus by ID error:", error);

        return sendError(
            res,
            500,
            "We encountered a problem retrieving this campus. Please try again."
        );
    }
};

/* =========================================================
   GET ACTIVE CAMPUS BY ID
   GET /api/campuses/active/:id
========================================================= */

export const getActiveCampusById: RequestHandler = async (req, res) => {
    try {
        const validation = campusIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The campus ID is not valid.",
                validation.error.flatten()
            );
        }

        const campus = await getActiveCampusByIdService(validation.data.id);

        if (!campus) {
            return sendError(
                res,
                404,
                "This campus could not be found or is currently unavailable."
            );
        }

        return sendSuccess(
            res,
            200,
            "Active campus retrieved successfully.",
            { campus }
        );
    } catch (error) {
        console.error("Get active campus error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the requested campus at this time."
        );
    }
};

/* =========================================================
   GET CAMPUS BY SLUG
   GET /api/campuses/slug/:slug
========================================================= */

export const getCampusBySlug: RequestHandler = async (req, res) => {
    try {
        const validation = campusSlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The campus URL is invalid. Please check the campus slug.",
                validation.error.flatten()
            );
        }

        const campus = await getCampusBySlugService(validation.data.slug);

        if (!campus) {
            return sendError(
                res,
                404,
                "We couldn't find a campus with that URL."
            );
        }

        return sendSuccess(
            res,
            200,
            "Campus details retrieved successfully.",
            { campus }
        );
    } catch (error) {
        console.error("Get campus by slug error:", error);

        return sendError(
            res,
            500,
            "An error occurred while retrieving campus information."
        );
    }
};

/* =========================================================
   GET ACTIVE CAMPUS BY SLUG
   GET /api/campuses/active/slug/:slug
========================================================= */

export const getActiveCampusBySlug: RequestHandler = async (req, res) => {
    try {
        const validation = campusSlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid campus URL.",
                validation.error.flatten()
            );
        }

        const campus = await getActiveCampusBySlugService(
            validation.data.slug
        );

        if (!campus) {
            return sendError(
                res,
                404,
                "This campus is unavailable or has not been activated yet."
            );
        }

        return sendSuccess(
            res,
            200,
            "Campus page loaded successfully.",
            { campus }
        );
    } catch (error) {
        console.error("Get active campus by slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't load this campus page. Please try again later."
        );
    }
};

/* =========================================================
   GET CAMPUS BY NAME
   GET /api/campuses/name/:name
========================================================= */

export const getCampusByName: RequestHandler = async (req, res) => {
    try {
        const validation = campusNameParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid campus name.",
                validation.error.flatten()
            );
        }

        const campus = await getCampusByNameService(validation.data.name);

        if (!campus) {
            return sendError(
                res,
                404,
                "No campus was found with the name you provided."
            );
        }

        return sendSuccess(
            res,
            200,
            "Campus found successfully.",
            { campus }
        );
    } catch (error) {
        console.error("Get campus by name error:", error);

        return sendError(
            res,
            500,
            "Unable to search for this campus right now."
        );
    }
};

/* =========================================================
   LIST ALL CAMPUSES
   GET /api/campuses
========================================================= */

export const listCampuses: RequestHandler = async (req, res) => {
    try {
        const validation = listCampusesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Some of the filters or pagination parameters are invalid.",
                validation.error.flatten()
            );
        }

        const result = await listCampusesService(validation.data);

        return sendSuccess(
            res,
            200,
            "Campuses retrieved successfully.",
            result
        );
    } catch (error) {
        console.error("List campuses error:", error);

        return sendError(
            res,
            500,
            "We couldn't retrieve the campus directory. Please try again later."
        );
    }
};

/* =========================================================
   LIST ACTIVE CAMPUSES
   GET /api/campuses/active
========================================================= */



export const getActiveCampuses: RequestHandler = async (_req, res) => {
    try {
        const result = await getActiveCampusesService();

        const campuses = result.data;
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `Successfully retrieved ${total} active campus(es) available on KampoMarket.`
                : "There are currently no active campuses available on KampoMarket.",
            {
                campuses,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get active campuses error:", error);

        return sendError(
            res,
            500,
            "Unable to load active campuses at the moment. Please try again later."
        );
    }
};



/* =========================================================
   LIST INACTIVE CAMPUSES
   GET /api/campuses/inactive
========================================================= */



export const getInactiveCampuses: RequestHandler = async (_req, res) => {
    try {
        const result = await getInactiveCampusesService();

        const campuses = result.data;
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `Successfully retrieved ${total} inactive campus(es).`
                : "There are currently no inactive campuses.",
            {
                campuses,
                count: total,
                pagination: result.pagination,
            }
        );
    } catch (error) {
        console.error("Get inactive campuses error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve inactive campus records. Please try again later."
        );
    }
};



/* =========================================================
   SEARCH CAMPUSES
   GET /api/campuses/search?q=...
========================================================= */



export const searchCampuses: RequestHandler = async (req, res) => {
    try {
        const validation = searchCampusesValidator.safeParse(req.query);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please enter a valid search term.",
                validation.error.flatten()
            );
        }

        const { search } = validation.data;

        const result = await searchCampusesService(search);

        const campuses = result.data;
        const total = result.pagination.total;

        return sendSuccess(
            res,
            200,
            total > 0
                ? `We found ${total} campus(es) matching "${search}".`
                : `No campuses matched "${search}". Try a different campus name or location.`,
            {
                campuses,
                count: total,
                pagination: result.pagination,
                search,
            }
        );

    } catch (error) {
        console.error("Search campuses error:", error);

        return sendError(
            res,
            500,
            "Campus search is temporarily unavailable. Please try again later."
        );
    }
};


/* =========================================================
   GET CAMPUSES BY COUNTY
   GET /api/campuses/county/:county
========================================================= */

export const getCampusesByCounty: RequestHandler = async (req, res) => {
    try {
        const validation = campusCountyValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid county name.",
                validation.error.flatten()
            );
        }

        const { county } = validation.data;

        const campuses = await getCampusesByCountyService(county);

        return sendSuccess(
            res,
            200,
            campuses.length > 0
                ? `We found ${campuses.length} campus(es) in ${county} County.`
                : `No campuses are currently registered in ${county} County.`,
            {
                county,
                campuses,
                count: campuses.length,
            }
        );
    } catch (error) {
        console.error("Get campuses by county error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve campuses for the selected county."
        );
    }
};

/* =========================================================
   GET CAMPUSES BY TOWN
   GET /api/campuses/town/:town
========================================================= */

export const getCampusesByTown: RequestHandler = async (req, res) => {
    try {
        const validation = campusTownValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid town name.",
                validation.error.flatten()
            );
        }

        const { town } = validation.data;

        const campuses = await getCampusesByTownService(town);

        return sendSuccess(
            res,
            200,
            campuses.length > 0
                ? `We found ${campuses.length} campus(es) in ${town}.`
                : `No campuses are currently registered in ${town}.`,
            {
                town,
                campuses,
                count: campuses.length,
            }
        );
    } catch (error) {
        console.error("Get campuses by town error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve campuses for the selected town."
        );
    }
};

/* =========================================================
   UPDATE CAMPUS
   PATCH /api/campuses/:id
========================================================= */

export const updateCampus: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = campusIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The campus ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateCampusValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "We couldn't update this campus because some of the information is invalid.",
                bodyValidation.error.flatten()
            );
        }

        const { id } = paramsValidation.data;

        const updatedCampus = await updateCampusService(
            id,
            bodyValidation.data
        );

        if (!updatedCampus) {
            return sendError(
                res,
                404,
                "The campus you're trying to update could not be found."
            );
        }

        return sendSuccess(
            res,
            200,
            `${updatedCampus.name} has been updated successfully.`,
            { campus: updatedCampus }
        );
    } catch (error) {
        console.error("Update campus error:", error);

        if (isDuplicateError(error)) {
            return sendError(
                res,
                409,
                "Another campus already uses the name or URL slug you entered. Please choose different details."
            );
        }

        return sendError(
            res,
            500,
            "We couldn't save your campus changes. Please try again later."
        );
    }
};

/* =========================================================
   ACTIVATE CAMPUS
   PATCH /api/campuses/:id/activate
========================================================= */

export const activateCampus: RequestHandler = async (req, res) => {
    try {
        const validation = campusIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The campus ID is invalid.",
                validation.error.flatten()
            );
        }

        const campus = await activateCampusService(validation.data.id);

        if (!campus) {
            return sendError(
                res,
                404,
                "We couldn't find the campus you want to activate."
            );
        }

        return sendSuccess(
            res,
            200,
            `${campus.name} is now active on KampoMarket and can be accessed by users.`,
            { campus }
        );
    } catch (error) {
        console.error("Activate campus error:", error);

        return sendError(
            res,
            500,
            "We couldn't activate this campus. Please try again."
        );
    }
};

/* =========================================================
   DEACTIVATE CAMPUS
   PATCH /api/campuses/:id/deactivate
========================================================= */

export const deactivateCampus: RequestHandler = async (req, res) => {
    try {
        const validation = campusIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The campus ID is invalid.",
                validation.error.flatten()
            );
        }

        const campus = await deactivateCampusService(validation.data.id);

        if (!campus) {
            return sendError(
                res,
                404,
                "We couldn't find the campus you want to deactivate."
            );
        }

        return sendSuccess(
            res,
            200,
            `${campus.name} has been deactivated. It will no longer appear in the active campus directory.`,
            { campus }
        );
    } catch (error) {
        console.error("Deactivate campus error:", error);

        return sendError(
            res,
            500,
            "We couldn't deactivate this campus. Please try again."
        );
    }
};

/* =========================================================
   UPDATE CAMPUS STATUS
   PATCH /api/campuses/:id/status
========================================================= */

export const updateCampusStatus: RequestHandler = async (req, res) => {
    try {
        const paramsValidation = campusIdValidator.safeParse(req.params);

        if (!paramsValidation.success) {
            return sendError(
                res,
                400,
                "The campus ID provided is invalid.",
                paramsValidation.error.flatten()
            );
        }

        const bodyValidation = updateCampusStatusValidator.safeParse(req.body);

        if (!bodyValidation.success) {
            return sendError(
                res,
                400,
                "Please specify a valid campus status.",
                bodyValidation.error.flatten()
            );
        }

        const { id } = paramsValidation.data;
        const { isActive } = bodyValidation.data;

        const campus = isActive
            ? await activateCampusService(id)
            : await deactivateCampusService(id);

        if (!campus) {
            return sendError(
                res,
                404,
                "The campus whose status you want to change could not be found."
            );
        }

        return sendSuccess(
            res,
            200,
            isActive
                ? `${campus.name} has been successfully activated.`
                : `${campus.name} has been successfully deactivated.`,
            { campus }
        );
    } catch (error) {
        console.error("Update campus status error:", error);

        return sendError(
            res,
            500,
            "We couldn't update the campus status. Please try again later."
        );
    }
};

/* =========================================================
   DELETE CAMPUS
   DELETE /api/campuses/:id
========================================================= */

export const deleteCampus: RequestHandler = async (req, res) => {
    try {
        const validation = campusIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "The campus ID provided is invalid.",
                validation.error.flatten()
            );
        }

        const campus = await deleteCampusService(validation.data.id);

        if (!campus) {
            return sendError(
                res,
                404,
                "The campus you're trying to remove could not be found."
            );
        }

        return sendSuccess(
            res,
            200,
            `${campus.name} has been removed from the active campus directory. Its existing records have been preserved.`,
            { campus }
        );
    } catch (error) {
        console.error("Delete campus error:", error);

        return sendError(
            res,
            500,
            "We couldn't remove this campus. Please try again later."
        );
    }
};

/* =========================================================
   CHECK CAMPUS EXISTENCE
   GET /api/campuses/:id/exists
========================================================= */

export const checkCampusExists: RequestHandler = async (req, res) => {
    try {
        const validation = campusIdValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid campus ID.",
                validation.error.flatten()
            );
        }

        const exists = await campusExistsService(validation.data.id);

        return sendSuccess(
            res,
            200,
            exists
                ? "The requested campus exists."
                : "No campus exists with the provided ID.",
            { exists }
        );
    } catch (error) {
        console.error("Check campus existence error:", error);

        return sendError(
            res,
            500,
            "Unable to verify campus existence at this time."
        );
    }
};

/* =========================================================
   CHECK CAMPUS SLUG
   GET /api/campuses/check-slug/:slug
========================================================= */

export const checkCampusSlug: RequestHandler = async (req, res) => {
    try {
        const validation = campusSlugParamValidator.safeParse(req.params);

        if (!validation.success) {
            return sendError(
                res,
                400,
                "Please provide a valid campus URL slug.",
                validation.error.flatten()
            );
        }

        const exists = await campusSlugExistsService(validation.data.slug);

        return sendSuccess(
            res,
            200,
            exists
                ? "This campus URL is already in use. Please choose another."
                : "Great! This campus URL is available.",
            {
                slug: validation.data.slug,
                exists,
                available: !exists,
            }
        );
    } catch (error) {
        console.error("Check campus slug error:", error);

        return sendError(
            res,
            500,
            "We couldn't check the availability of this campus URL."
        );
    }
};

/* =========================================================
   GET CAMPUS STATISTICS
   GET /api/campuses/stats
========================================================= */

export const getCampusStats: RequestHandler = async (_req, res) => {
    try {
        const stats = await getCampusStatsService();

        return sendSuccess(
            res,
            200,
            "Campus statistics retrieved successfully.",
            { stats }
        );
    } catch (error) {
        console.error("Get campus statistics error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve campus statistics at this time."
        );
    }
};

/* =========================================================
   COUNT ALL CAMPUSES
   GET /api/campuses/count
========================================================= */

export const getCampusCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countCampusesService();

        return sendSuccess(
            res,
            200,
            "Total campus count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get campus count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the total campus count."
        );
    }
};

/* =========================================================
   COUNT ACTIVE CAMPUSES
   GET /api/campuses/count/active
========================================================= */

export const getActiveCampusCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countActiveCampusesService();

        return sendSuccess(
            res,
            200,
            "Active campus count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get active campus count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the active campus count."
        );
    }
};

/* =========================================================
   COUNT INACTIVE CAMPUSES
   GET /api/campuses/count/inactive
========================================================= */

export const getInactiveCampusCount: RequestHandler = async (_req, res) => {
    try {
        const count = await countInactiveCampusesService();

        return sendSuccess(
            res,
            200,
            "Inactive campus count retrieved successfully.",
            { count }
        );
    } catch (error) {
        console.error("Get inactive campus count error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the inactive campus count."
        );
    }
};

/* =========================================================
   GET ALL CAMPUS COUNTIES
   GET /api/campuses/locations/counties
========================================================= */

export const getCampusCounties: RequestHandler = async (_req, res) => {
    try {
        const counties = await getCampusCountiesService();

        return sendSuccess(
            res,
            200,
            "Campus counties retrieved successfully.",
            {
                counties,
                count: counties.length,
            }
        );
    } catch (error) {
        console.error("Get campus counties error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the available campus counties."
        );
    }
};

/* =========================================================
   GET ALL CAMPUS TOWNS
   GET /api/campuses/locations/towns
========================================================= */

export const getCampusTowns: RequestHandler = async (_req, res) => {
    try {
        const towns = await getCampusTownsService();

        return sendSuccess(
            res,
            200,
            "Campus towns retrieved successfully.",
            {
                towns,
                count: towns.length,
            }
        );
    } catch (error) {
        console.error("Get campus towns error:", error);

        return sendError(
            res,
            500,
            "Unable to retrieve the available campus towns."
        );
    }
};
