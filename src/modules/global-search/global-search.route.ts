// src/modules/global-search/global-search.route.ts
import { Router } from "express";
import { globalSearch } from "./global-search.controller";

const router = Router();

/**
 * GET /api/search?search=makeup&campusId=...&types=service,provider,listing,product&page=1&limit=20
 *
 * Public route — no authentication required.
 */
router.get("/", globalSearch);

export default router;