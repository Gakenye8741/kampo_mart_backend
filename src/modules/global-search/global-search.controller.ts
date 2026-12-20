// src/modules/global-search/global-search.controller.ts
import type { RequestHandler } from "express";
import { globalSearchService } from "./global-search.service";
import { globalSearchQueryValidator } from "../../validators/global-search.validator";


const sendSuccess = (res: any, status: number, message: string, data?: unknown) =>
  res.status(status).json({ success: true, message, ...(data !== undefined && { data }) });

const sendError = (res: any, status: number, message: string, errors?: unknown) =>
  res.status(status).json({ success: false, message, ...(errors !== undefined && { errors }) });

export const globalSearch: RequestHandler = async (req, res) => {
  try {
    const validation = globalSearchQueryValidator.safeParse(req.query);

    if (!validation.success) {
      return sendError(res, 400, "Invalid search parameters", validation.error.flatten());
    }

    const result = await globalSearchService(validation.data);

    return sendSuccess(res, 200, `Found ${result.pagination.total} results`, result);
  } catch (error: any) {
    console.error("Global search error:", error);

    const message: string = typeof error?.message === "string" ? error.message : "";

    if (message.toLowerCase().includes("required")) {
      return sendError(res, 400, message);
    }

    return sendError(res, 500, "Something went wrong while searching. Please try again.");
  }
};