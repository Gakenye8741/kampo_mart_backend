// src/server.ts

import express, { Application, Request, Response, NextFunction } from "express";
import dotenv from "dotenv";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import authRouter from "./modules/Auth/auth.route";
import campusRouter from "./modules/campus/campus.route";
import categoryRouter from "./modules/categories/categories.route";
import listingsRouter from "./modules/listings/listing.route";
import savedItemsRouter from "./modules/savedItems/saved-items.route";
import servicesRouter from "./modules/Services/services.route";
import verificationsRouter from "./modules/verifications/verifications.route";
import globalSearchRouter from "./modules/global-search/global-search.route";
import businessRouter from "./modules/businesses/business.routes";
import reviewRouter from "./modules/reviews/review.routes";
import monetizationRouter from "./modules/monetization/monetization.routes";



dotenv.config();

const app: Application = express();

const PORT = Number(process.env.PORT) || 5000;
const NODE_ENV = process.env.NODE_ENV || "development";

// Trust reverse proxies in production (e.g. Nginx, Render, Railway).
if (NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

app.use(helmet());

// ==========================================
// CORS CONFIGURATION
// ==========================================

const allowedOrigins = (
  process.env.CLIENT_URL || "http://localhost:5173"
)
  .split(",")
  .map((origin) => origin.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (e.g. server-to-server).
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Accept", "X-Requested-With"],
  })
);

// ==========================================
// BODY & COOKIE PARSING
// ==========================================

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ==========================================
// HTTP REQUEST LOGGING
// ==========================================

app.use(morgan(NODE_ENV === "production" ? "combined" : "dev"));

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Welcome to the API 🚀",
    environment: NODE_ENV,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/health", (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "API is healthy",
    uptime: process.uptime(),
  });
});

// ==========================================
// API ROUTES
// ==========================================

app.use("/api/auth", authRouter);
app.use("/api/campuses", campusRouter);
app.use("/api/categories", categoryRouter);
app.use("/api/listings", listingsRouter);
app.use("/api/saved", savedItemsRouter);
app.use("/api/services", servicesRouter);
app.use("/api/verifications", verificationsRouter);
app.use("/api/businesses", businessRouter);

app.use("/api/search", globalSearchRouter);
app.use("/api/reviews", reviewRouter);
app.use("/api/monetization", monetizationRouter);

// ==========================================
// 404 HANDLER
// ==========================================

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use(
  (
    err: Error,
    _req: Request,
    res: Response,
    _next: NextFunction
  ) => {
    console.error("Server Error:", err.message);

    res.status(500).json({
      success: false,
      message:
        NODE_ENV === "production"
          ? "Internal server error"
          : err.message,
    });
  }
);

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
  console.log(`
  =========================================
       🚀 EXPRESS API SERVER STARTED
  =========================================
       Environment : ${NODE_ENV}
       Port        : ${PORT}
       Base URL    : http://localhost:${PORT}
       Auth API    : /api/auth
       Health      : /api/health
  =========================================
  `);
});

export default app;