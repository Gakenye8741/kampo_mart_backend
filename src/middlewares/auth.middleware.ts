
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

export type DecodedToken = {
  userId: string;
  email: string | null;
  role: UserRole;
  fullName?: string;
  campusId: string | null;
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
      user?: DecodedToken;
    }
  }
}

/* =========================================================
   HASH SESSION TOKEN
========================================================= */

const hashString = (input: string): string => {
  return crypto
    .createHash("sha256")
    .update(input)
    .digest("hex");
};

/* =========================================================
   VERIFY SESSION TOKEN
========================================================= */

export const verifyToken = async (
  token: string
): Promise<DecodedToken | null> => {

  // Hash the raw session token from the cookie.
  const tokenHash = hashString(token);

  // Find an active, non-expired session.
  const session = await getActiveSessionByTokenHashService(
    tokenHash
  );

  if (!session) {
    return null;
  }

  // Retrieve the user associated with the session.
  const user = await getUserByIdService(session.userId);

  if (!user) {
    return null;
  }

  // Prevent inactive accounts from accessing protected routes.
  if (!user.isActive) {
    return null;
  }

  // Validate the user's role.
  if (!validRoles.includes(user.role as UserRole)) {
    return null;
  }

  return {
    userId: user.id,
    email: user.email,
    role: user.role as UserRole,
    fullName: user.fullName,
    campusId: user.campusId,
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
   AUTHENTICATION & ROLE AUTHORIZATION
========================================================= */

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
          message: "Authentication token is missing",
        });
        return;
      }

      const decodedToken = await verifyToken(token);

      if (!decodedToken) {
        res.status(401).json({
          success: false,
          message: "Invalid or expired session",
        });
        return;
      }

      const allowedRoles =
        requiredRoles === "any"
          ? null
          : Array.isArray(requiredRoles)
            ? requiredRoles
            : [requiredRoles];

      if (
        allowedRoles &&
        !allowedRoles.includes(decodedToken.role)
      ) {
        res.status(403).json({
          success: false,
          message:
            "Forbidden: You do not have permission to access this resource",
        });
        return;
      }

      req.user = decodedToken;

      next();

    } catch (error) {
      console.error("Authentication middleware error:", error);

      res.status(500).json({
        success: false,
        message: "An error occurred while authenticating your session",
      });
    }
  };
};

/* =========================================================
   OPTIONAL AUTHENTICATION
   Guests can continue without a valid session.
========================================================= */

export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {

  try {
    const token = getToken(req);

    if (!token) {
      next();
      return;
    }

    const decodedToken = await verifyToken(token);

    if (decodedToken) {
      req.user = decodedToken;
    }

    next();

  } catch (error) {
    console.error("Optional authentication error:", error);
    next();
  }
};

/* =========================================================
   ROLE-SPECIFIC AUTHENTICATION
========================================================= */

export const adminAuth = authMiddleware("admin");

export const studentAuth = authMiddleware("student");

// Backward-compatible alias for existing routes.
export const userAuth = studentAuth;

export const businessAuth = authMiddleware("business");

export const landlordAuth = authMiddleware("landlord");

export const brandAuth = authMiddleware("brand");

export const ambassadorAuth = authMiddleware("ambassador");

/* =========================================================
   MULTIPLE-ROLE AUTHENTICATION
========================================================= */

export const adminOrStudentAuth = authMiddleware([
  "admin",
  "student",
]);

export const adminOrBusinessAuth = authMiddleware([
  "admin",
  "business",
]);

export const adminOrLandlordAuth = authMiddleware([
  "admin",
  "landlord",
]);

export const adminOrBrandAuth = authMiddleware([
  "admin",
  "brand",
]);

export const adminOrAmbassadorAuth = authMiddleware([
  "admin",
  "ambassador",
]);

/* =========================================================
   ANY AUTHENTICATED USER
========================================================= */

export const anyAuthenticatedUser = authMiddleware("any");
