// src/middlewares/auth.middleware.ts
import type { NextFunction, Request, Response } from "express";
import crypto from "crypto";
import dotenv from "dotenv";
import { getActiveSessionByTokenHashService, getUserByIdService } from "../modules/Auth/auth.service";

dotenv.config();

export type UserRole =
  | "student"
  | "business"
  | "landlord"
  | "brand"
  | "admin"
  | "ambassador";

/**
 * FIX: shape matches what the controller expects.
 * `id` (not `userId`) so `req.user.id` works.
 */
export type AuthUser = {
  id: string;
  email: string | null;
  role: UserRole;
  fullName: string;
  campusId: string | null;
};

export type AuthSession = {
  id: string;
  userId: string;
  expiresAt: Date;
};

const validRoles: UserRole[] = [
  "student",
  "business",
  "landlord",
  "brand",
  "admin",
  "ambassador",
];

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      session?: AuthSession; // FIX: controller reads req.session
    }
  }
}

/* =========================================================
   HASH SESSION TOKEN
========================================================= */

const hashString = (input: string): string =>
  crypto.createHash("sha256").update(input).digest("hex");

/* =========================================================
   VERIFY SESSION TOKEN
========================================================= */

export const verifyToken = async (
  token: string
): Promise<{ user: AuthUser; session: AuthSession } | null> => {
  const tokenHash = hashString(token);

  const session = await getActiveSessionByTokenHashService(tokenHash);
  if (!session) return null;

  const user = await getUserByIdService(session.userId);
  if (!user) return null;
  if (!user.isActive) return null;
  if (!validRoles.includes(user.role as UserRole)) return null;

  return {
    user: {
      id: user.id, // FIX: was userId
      email: user.email,
      role: user.role as UserRole,
      fullName: user.fullName,
      campusId: user.campusId,
    },
    session: {
      id: session.id,
      userId: session.userId,
      expiresAt: session.expiresAt,
    },
  };
};

/* =========================================================
   GET SESSION TOKEN
========================================================= */

const getToken = (req: Request): string | undefined => {
  const authorization = req.header("Authorization");
  return (
    req.cookies?.kmp_session ||
    req.cookies?.auth_token ||
    req.cookies?.token ||
    authorization?.match(/^Bearer\s+(.+)$/i)?.[1]
  );
};

/* =========================================================
   CORE MIDDLEWARE
========================================================= */

/**
 * authMiddleware("any")        → any authenticated user
 * authMiddleware("admin")      → admins only
 * authMiddleware(["a","b"])    → one of the listed roles
 */
export const authMiddleware = (
  requiredRoles: UserRole | UserRole[] | "any"
) => {
  return async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const token = getToken(req);
      if (!token) {
        res.status(401).json({
          success: false,
          error: "Authentication token is missing",
          code: "UNAUTHENTICATED",
        });
        return;
      }

      const verified = await verifyToken(token);
      if (!verified) {
        res.status(401).json({
          success: false,
          error: "Invalid or expired session",
          code: "SESSION_INVALID",
        });
        return;
      }

      const allowedRoles =
        requiredRoles === "any"
          ? null
          : Array.isArray(requiredRoles)
            ? requiredRoles
            : [requiredRoles];

      if (allowedRoles && !allowedRoles.includes(verified.user.role)) {
        res.status(403).json({
          success: false,
          error: "Forbidden: You do not have permission to access this resource",
          code: "FORBIDDEN",
        });
        return;
      }

      // FIX: attach both, so controller `req.user.id` and `req.session.id` work
      req.user = verified.user;
      req.session = verified.session;

      next();
    } catch (error) {
      console.error("Authentication middleware error:", error);
      res.status(500).json({
        success: false,
        error: "An error occurred while authenticating your session",
        code: "AUTH_ERROR",
      });
    }
  };
};

/* =========================================================
   NAMED HELPERS  (used by the routes file)
========================================================= */

/** Requires a valid session — any role. */
export const requireAuth = authMiddleware("any");

/** Requires a valid session + admin role. */
export const requireRole = (...roles: UserRole[]) =>
  authMiddleware(roles.length === 1 ? roles[0] : roles);

/* =========================================================
   OPTIONAL AUTH  (guests allowed)
========================================================= */

export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = getToken(req);
    if (!token) return next();

    const verified = await verifyToken(token);
    if (verified) {
      req.user = verified.user;
      req.session = verified.session;
    }
    next();
  } catch (error) {
    console.error("Optional authentication error:", error);
    next();
  }
};

/* =========================================================
   ROLE-SPECIFIC SHORTCUTS  (kept for backward compatibility)
========================================================= */

export const adminAuth = authMiddleware("admin");
export const studentAuth = authMiddleware("student");
export const userAuth = studentAuth; // legacy alias
export const businessAuth = authMiddleware("business");
export const landlordAuth = authMiddleware("landlord");
export const brandAuth = authMiddleware("brand");
export const ambassadorAuth = authMiddleware("ambassador");

export const adminOrStudentAuth = authMiddleware(["admin", "student"]);
export const adminOrBusinessAuth = authMiddleware(["admin", "business"]);
export const adminOrLandlordAuth = authMiddleware(["admin", "landlord"]);
export const adminOrBrandAuth = authMiddleware(["admin", "brand"]);
export const adminOrAmbassadorAuth = authMiddleware(["admin", "ambassador"]);

export const anyAuthenticatedUser = authMiddleware("any");