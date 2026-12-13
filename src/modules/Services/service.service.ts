import db from "../../drizzle/db";
import {
  serviceProviders,
  services,
  serviceImages,
  users,
  campuses,
  categories,
  reviews,
  adminAuditLogs,
  serviceStatusEnum,
  TInsertServiceProvider,
  TSelectServiceProvider,
  TInsertService,
  TSelectService,
  TSelectServiceImage,
  TSelectUser,
  TSelectCategory,
  TSelectCampus,
} from "../../drizzle/schema";

import { getCategoryAndDescendantIdsService } from "../categories/categories.service";

import {
  eq,
  and,
  or,
  asc,
  desc,
  count,
  ne,
  gte,
  lte,
  isNull,
  isNotNull,
  inArray,
  exists,
  sql,
  type SQL,
} from "drizzle-orm";

/* =========================================================
   TYPES & INTERFACES
   ========================================================= */

/**
 * Service status, derived from the service_status pgEnum
 * (draft, pending, active, suspended, removed).
 *
 * Providers and services share the same enum.
 */
export type ServiceStatus = TSelectService["status"];
export type ServiceProviderStatus = TSelectServiceProvider["status"];

/**
 * The person performing an action.
 *
 * The service layer enforces ownership:
 * - Providers (owners) can only manage their own providers/services.
 * - Admins can manage everything.
 *
 * Controllers build this from the authenticated user:
 *   { id: req.user.id, role: req.user.role }
 */
export interface ServiceActor {
  id: string;
  role: TSelectUser["role"];
}

/**
 * Public owner information that is safe to show on a provider page.
 *
 * Never includes phone, email, password hash, etc.
 */
export type ServiceOwnerSummary = Pick<
  TSelectUser,
  | "id"
  | "fullName"
  | "avatarUrl"
  | "trustTier"
  | "isPhoneVerified"
  | "createdAt"
>;

/**
 * Short category information shown on providers and services.
 */
export type ServiceCategorySummary = Pick<
  TSelectCategory,
  "id" | "name" | "slug" | "parentId"
>;

/**
 * Short campus information shown on providers and services.
 */
export type ServiceCampusSummary = Pick<
  TSelectCampus,
  "id" | "name" | "slug" | "county" | "town"
>;

/**
 * Public provider information shown on a service card.
 *
 * A service directory is meant to be contacted, so the business
 * phone / WhatsApp numbers ARE public here (they are the
 * provider's business lines, not the owner's account phone).
 */
export type ServiceProviderSummary = Pick<
  TSelectServiceProvider,
  | "id"
  | "name"
  | "slug"
  | "logoUrl"
  | "isVerified"
  | "ratingAvg"
  | "ratingCount"
  | "phone"
  | "whatsapp"
>;

/**
 * Provider card.
 *
 * Lightweight shape used in directories, search results
 * and campus pages.
 */
export type ServiceProviderCard = TSelectServiceProvider & {
  category: ServiceCategorySummary | null;
  campus: ServiceCampusSummary;
};

/**
 * Full provider details.
 *
 * Includes the owner, campus, category and the provider's services.
 * Public callers only receive ACTIVE + available services.
 */
export type ServiceProviderDetails = ServiceProviderCard & {
  owner: ServiceOwnerSummary;
  services: TSelectService[];
};

/**
 * Service card.
 *
 * Lightweight shape used in feeds and search results.
 * Contains only the cover image.
 */
export type ServiceCard = TSelectService & {
  provider: ServiceProviderSummary;
  category: ServiceCategorySummary | null;
  images: TSelectServiceImage[];
};

/**
 * Full service details.
 *
 * Includes the provider, campus, category and every image
 * (cover image first).
 */
export type ServiceDetails = TSelectService & {
  provider: ServiceProviderSummary;
  campus: ServiceCampusSummary;
  category: ServiceCategorySummary | null;
  images: TSelectServiceImage[];
};

/**
 * Supported provider sorting fields.
 * "distance" requires nearLatitude + nearLongitude.
 */
export type ServiceProviderSortBy =
  | "createdAt"
  | "updatedAt"
  | "name"
  | "ratingAvg"
  | "ratingCount"
  | "viewCount"
  | "distance";

/**
 * Supported service sorting fields.
 * "providerRating" sorts by the owning provider's average rating.
 */
export type ServiceSortBy =
  | "createdAt"
  | "updatedAt"
  | "priceMinKes"
  | "title"
  | "providerRating";

export type ServiceSortOrder = "asc" | "desc";

/**
 * Provider filters.
 *
 * Used by:
 * - Service directory
 * - Search and filtering interfaces
 * - Owner dashboards ("My providers")
 * - Admin moderation queue
 */
export interface ListServiceProvidersFilters {
  search?: string;
  campusId?: string;

  categoryId?: string;
  /** Include providers from child categories (default: true) */
  includeSubcategories?: boolean;

  ownerId?: string;
  status?: ServiceProviderStatus | ServiceProviderStatus[];
  isVerified?: boolean;
  /** Minimum average rating (0 - 5) */
  minRating?: number;

  /** "Near me" search. All three must be supplied together. */
  nearLatitude?: number;
  nearLongitude?: number;
  radiusKm?: number;

  /** Only providers that may be shown to the public (active) */
  publicOnly?: boolean;
  /** Include soft-deleted providers (admin only) */
  includeDeleted?: boolean;
  /** Show verified providers first (default: false) */
  verifiedFirst?: boolean;

  page?: number;
  limit?: number;

  sortBy?: ServiceProviderSortBy;
  sortOrder?: ServiceSortOrder;
}

/**
 * Service filters.
 *
 * Used by:
 * - Services feed
 * - Search and filtering interfaces
 * - Owner dashboards ("My services")
 * - Admin moderation queue
 */
export interface ListServicesFilters {
  search?: string;
  campusId?: string;

  categoryId?: string;
  /** Include services from child categories (default: true) */
  includeSubcategories?: boolean;

  providerId?: string;
  /** Services belonging to any provider owned by this user */
  ownerId?: string;

  status?: ServiceStatus | ServiceStatus[];
  /** Owner-controlled availability toggle */
  isActive?: boolean;

  /**
   * Price range filter. A service matches when its price range
   * OVERLAPS the requested range.
   */
  minPriceKes?: number;
  maxPriceKes?: number;
  /** Also return "contact for a quote" services without prices */
  includeUnpriced?: boolean;
  pricingUnit?: string;

  providerVerified?: boolean;
  minProviderRating?: number;

  createdAfter?: Date;
  excludeId?: string;

  /**
   * Only services that may be shown to the public:
   * service active + available AND provider active + not deleted.
   */
  publicOnly?: boolean;
  /** Include soft-deleted ("removed") services (admin only) */
  includeRemoved?: boolean;

  page?: number;
  limit?: number;

  sortBy?: ServiceSortBy;
  sortOrder?: ServiceSortOrder;
}

/**
 * Pagination metadata.
 */
export interface ServicePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedServiceProviders {
  data: ServiceProviderCard[];
  pagination: ServicePagination;
}

export interface PaginatedServices {
  data: ServiceCard[];
  pagination: ServicePagination;
}

/**
 * Image supplied when creating or adding service images.
 */
export interface ServiceImageInput {
  url: string;
  sortOrder?: number;
  isCover?: boolean;
}

/**
 * Required and optional fields when creating a provider.
 *
 * Server-controlled fields cannot be supplied:
 * - id, slug, createdAt, updatedAt, deletedAt
 * - isVerified, ratingAvg, ratingCount, viewCount
 * - status (only "draft" or "pending" can be requested)
 */
export type CreateServiceProviderPayload = Pick<
  TInsertServiceProvider,
  "ownerId" | "campusId" | "name"
> &
  Partial<
    Pick<
      TInsertServiceProvider,
      | "categoryId"
      | "description"
      | "phone"
      | "whatsapp"
      | "email"
      | "logoUrl"
      | "coverUrl"
      | "address"
    >
  > & {
    /** Decimal degrees. Must be supplied together with longitude. */
    latitude?: number | null;
    longitude?: number | null;
    status?: "draft" | "pending";
  };

export interface CreateServiceProviderOptions {
  /**
   * Publish immediately (skip moderation).
   * Intended for trusted owners or admins.
   */
  autoApprove?: boolean;
  /**
   * The caller. Required so the service can enforce that
   * owners can only create providers for their own campus.
   */
  actor: ServiceActor;
}

/**
 * Allowed provider update fields.
 *
 * Prevents clients from changing:
 * - id, slug, ownerId, campusId
 * - status (use the status services)
 * - isVerified (use the verification services)
 * - ratingAvg, ratingCount, viewCount
 */
export type UpdateServiceProviderPayload = Partial<
  Pick<
    TInsertServiceProvider,
    | "name"
    | "description"
    | "categoryId"
    | "phone"
    | "whatsapp"
    | "email"
    | "logoUrl"
    | "coverUrl"
    | "address"
  >
> & {
  latitude?: number | null;
  longitude?: number | null;
};

export interface UpdateServiceProviderOptions {
  /**
   * When an owner edits the name, description or category of an
   * ACTIVE provider, send it back to "pending" for re-approval.
   */
  requireReapproval?: boolean;
}

/**
 * Required and optional fields when creating a service.
 *
 * The campus is ALWAYS inherited from the provider.
 */
export type CreateServicePayload = Pick<
  TInsertService,
  "providerId" | "title" | "description"
> &
  Partial<
    Pick<
      TInsertService,
      "categoryId" | "priceMinKes" | "priceMaxKes" | "pricingUnit"
    >
  > & {
    status?: "draft" | "pending";
  };

export interface CreateServiceOptions {
  /**
   * Publish immediately (skip moderation).
   * Only applies when the provider itself is active.
   */
  autoApprove?: boolean;
  actor: ServiceActor;
}

/**
 * Allowed service update fields.
 *
 * Prevents clients from changing:
 * - id, providerId, campusId
 * - status (use the status services)
 * - isActive (use setServiceAvailabilityService)
 */
export type UpdateServicePayload = Partial<
  Pick<
    TInsertService,
    | "title"
    | "description"
    | "categoryId"
    | "priceMinKes"
    | "priceMaxKes"
    | "pricingUnit"
  >
>;

export interface UpdateServiceOptions {
  /**
   * When an owner edits the title, description or category of an
   * ACTIVE service, send it back to "pending" for re-approval.
   */
  requireReapproval?: boolean;
}

export interface ChangeServiceStatusOptions {
  /** Moderation note (stored in the admin audit log) */
  reason?: string;
  /** Publish immediately when moving to "pending" */
  autoApprove?: boolean;
}

export interface ReorderServiceImageItem {
  id: string;
  sortOrder: number;
}

/**
 * Admin dashboard statistics (providers).
 */
export interface ServiceProviderStats {
  total: number;
  byStatus: Record<string, number>;
  verified: number;
  averageRating: number;
}

/**
 * Admin dashboard statistics (services).
 */
export interface ServiceStats {
  total: number;
  byStatus: Record<string, number>;
  unavailable: number;
  averageMinPriceKes: number;
}

/**
 * Owner dashboard statistics.
 */
export interface OwnerServiceStats {
  providers: {
    total: number;
    byStatus: Record<string, number>;
    totalViews: number;
  };
  services: {
    total: number;
    byStatus: Record<string, number>;
  };
}

export interface ServicePriceRange {
  minPriceKes: number;
  maxPriceKes: number;
}

export interface ServiceCategoryCount {
  categoryId: string | null;
  total: number;
}

/* =========================================================
   CONSTANTS
   ========================================================= */

/** Maximum images per service. */
const MAX_SERVICE_IMAGES = 10;

/** Maximum price (KES). */
const MAX_PRICE_KES = 100_000_000;

/** Maximum (non-removed) providers per owner. */
const MAX_PROVIDERS_PER_OWNER = 5;

/** Maximum (non-removed) services per provider. */
const MAX_SERVICES_PER_PROVIDER = 50;

/** Statuses that count as "open" for limits and duplicate checks. */
const OPEN_STATUSES: ServiceStatus[] = ["draft", "pending", "active"];

/**
 * Status changes owners may make themselves.
 *
 * Owners can never publish directly (pending -> active), which is
 * reserved for admins / autoApprove. Suspended items can only be
 * reinstated by an admin. Removal goes through the delete services.
 *
 * Shared by providers and services (same enum).
 */
const OWNER_STATUS_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  draft: ["pending"],
  pending: ["draft"],
  active: ["draft"],
  suspended: [],
  removed: [],
};

/* ---- Reusable column selections (keep API shapes consistent) ---- */

const ownerSummaryColumns = {
  id: true,
  fullName: true,
  avatarUrl: true,
  trustTier: true,
  isPhoneVerified: true,
  createdAt: true,
} as const;

const categorySummaryColumns = {
  id: true,
  name: true,
  slug: true,
  parentId: true,
} as const;

const campusSummaryColumns = {
  id: true,
  name: true,
  slug: true,
  county: true,
  town: true,
} as const;

const providerSummaryColumns = {
  id: true,
  name: true,
  slug: true,
  logoUrl: true,
  isVerified: true,
  ratingAvg: true,
  ratingCount: true,
  phone: true,
  whatsapp: true,
} as const;

/* =========================================================
   INTERNAL HELPERS
   ========================================================= */

type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type DbExecutor = typeof db | DbTransaction;

/**
 * Normalizes pagination values.
 */
const normalizePagination = (page?: number, limit?: number) => {
  const safePage =
    Number.isFinite(page) && page ? Math.max(1, Math.floor(page)) : 1;

  const safeLimit =
    Number.isFinite(limit) && limit
      ? Math.min(100, Math.max(1, Math.floor(limit)))
      : 20;

  return {
    page: safePage,
    limit: safeLimit,
    offset: (safePage - 1) * safeLimit,
  };
};

const buildPagination = (
  page: number,
  limit: number,
  total: number
): ServicePagination => {
  const totalPages = Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
};

/**
 * Escapes LIKE wildcards so user input is matched literally.
 * Use together with `ILIKE ... ESCAPE '\'`.
 */
const escapeLike = (value: string): string => {
  return value.replace(/[\\%_]/g, "\\$&");
};

/**
 * Builds a `%term%` pattern string safe for `ILIKE ESCAPE '\'`.
 */
const sqlPattern = (value: string): string => {
  return `%${escapeLike(value)}%`;
};

const toArray = <T>(value: T | T[]): T[] => {
  return Array.isArray(value) ? value : [value];
};

const isAdminActor = (actor: ServiceActor): boolean => {
  return actor.role === "admin";
};

const assertAdmin = (actor: ServiceActor): void => {
  if (!isAdminActor(actor)) {
    throw new Error("Only administrators can perform this action");
  }
};

const isValidHttpUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

/**
 * Records an admin moderation action.
 *
 * The moderation_actions enum only covers listings / users, so
 * service moderation is written to admin_audit_logs instead.
 * The rejection / suspension reason lives in `metadata.reason`.
 */
const recordAdminAction = async (
  executor: DbExecutor,
  adminId: string,
  action: string,
  targetType: "service_provider" | "service",
  targetId: string,
  metadata: Record<string, unknown> = {}
): Promise<void> => {
  await executor.insert(adminAuditLogs).values({
    adminId,
    action,
    targetType,
    targetId,
    metadata,
  });
};

/**
 * Requires a moderation reason of at least 3 characters.
 */
const requireReason = (reason: string | undefined, label: string): string => {
  const value = reason?.trim();

  if (!value || value.length < 3) {
    throw new Error(`A reason is required to ${label}`);
  }

  return value;
};

/* ---------------------- Field validation ---------------------- */

const cleanProviderName = (name: string): string => {
  const value = name?.trim();

  if (!value) {
    throw new Error("Provider name is required");
  }

  if (value.length < 2 || value.length > 255) {
    throw new Error("Provider name must be between 2 and 255 characters");
  }

  return value;
};

const cleanServiceTitle = (title: string): string => {
  const value = title?.trim();

  if (!value) {
    throw new Error("Service title is required");
  }

  if (value.length < 3 || value.length > 255) {
    throw new Error("Service title must be between 3 and 255 characters");
  }

  return value;
};

const cleanServiceDescription = (description: string): string => {
  const value = description?.trim();

  if (!value) {
    throw new Error("Service description is required");
  }

  if (value.length < 10 || value.length > 5000) {
    throw new Error(
      "Service description must be between 10 and 5000 characters"
    );
  }

  return value;
};

/**
 * Provider descriptions are optional.
 */
const cleanProviderDescription = (
  description: string | null | undefined
): string | null | undefined => {
  if (description === undefined) return undefined;
  if (description === null || !description.trim()) return null;

  const value = description.trim();

  if (value.length > 5000) {
    throw new Error("Description cannot exceed 5000 characters");
  }

  return value;
};

const cleanAddress = (
  address: string | null | undefined
): string | null | undefined => {
  if (address === undefined) return undefined;
  if (address === null || !address.trim()) return null;

  const value = address.trim();

  if (value.length > 500) {
    throw new Error("Address cannot exceed 500 characters");
  }

  return value;
};

/**
 * Validates an optional image URL (logo / cover).
 */
const cleanOptionalUrl = (
  url: string | null | undefined,
  label: string
): string | null | undefined => {
  if (url === undefined) return undefined;
  if (url === null || !url.trim()) return null;

  const value = url.trim();

  if (!isValidHttpUrl(value)) {
    throw new Error(`Invalid ${label} URL`);
  }

  return value;
};

const cleanEmail = (
  email: string | null | undefined
): string | null | undefined => {
  if (email === undefined) return undefined;
  if (email === null || !email.trim()) return null;

  const value = email.trim().toLowerCase();

  if (value.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new Error("Please provide a valid email address");
  }

  return value;
};

/**
 * Normalizes Kenyan phone numbers to 254XXXXXXXXX.
 * Required for WhatsApp and M-Pesa integrations.
 */
const cleanPhone = (
  phone: string | null | undefined
): string | null | undefined => {
  if (phone === undefined) return undefined;
  if (phone === null || !phone.trim()) return null;

  let value = phone.replace(/[\s-]/g, "");

  if (/^0[17]\d{8}$/.test(value)) {
    value = "254" + value.slice(1);
  } else if (/^\+254[17]\d{8}$/.test(value)) {
    value = value.slice(1);
  } else if (/^[17]\d{8}$/.test(value)) {
    value = "254" + value;
  }

  if (!/^254[17]\d{8}$/.test(value)) {
    throw new Error("Please provide a valid Kenyan phone number");
  }

  return value;
};

/**
 * Validates a coordinate pair.
 *
 * - Both undefined  -> undefined (no change)
 * - Both null       -> clears the location
 * - Both numbers    -> validated and stored as numeric strings
 * - Anything else   -> error (they must be supplied together)
 *
 * Drizzle's numeric() columns use strings, hence the conversion.
 */
const cleanCoordinates = (
  latitude: number | null | undefined,
  longitude: number | null | undefined
): { latitude: string | null; longitude: string | null } | undefined => {
  if (latitude === undefined && longitude === undefined) return undefined;

  if (latitude === null && longitude === null) {
    return { latitude: null, longitude: null };
  }

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    throw new Error("Latitude and longitude must be supplied together");
  }

  if (latitude < -90 || latitude > 90) {
    throw new Error("Latitude must be between -90 and 90");
  }

  if (longitude < -180 || longitude > 180) {
    throw new Error("Longitude must be between -180 and 180");
  }

  return {
    latitude: latitude.toFixed(7),
    longitude: longitude.toFixed(7),
  };
};

const cleanOptionalPrice = (
  value: number | null | undefined,
  label: string
): number | null | undefined => {
  if (value === undefined) return undefined;
  if (value === null) return null;

  if (!Number.isInteger(value)) {
    throw new Error(`${label} must be a whole number in KES`);
  }

  if (value < 0 || value > MAX_PRICE_KES) {
    throw new Error(
      `${label} must be between 0 and ${MAX_PRICE_KES.toLocaleString()} KES`
    );
  }

  return value;
};

/**
 * Validates the FINAL min / max pair (after merging with stored values).
 */
const assertValidPriceRange = (
  min: number | null | undefined,
  max: number | null | undefined
): void => {
  if (min != null && max != null && min > max) {
    throw new Error("Minimum price cannot be greater than maximum price");
  }
};

const cleanPricingUnit = (
  unit: string | null | undefined
): string | null | undefined => {
  if (unit === undefined) return undefined;
  if (unit === null || !unit.trim()) return null;

  const value = unit.trim();

  if (value.length > 60) {
    throw new Error("Pricing unit cannot exceed 60 characters");
  }

  return value;
};

/**
 * Cleans, validates and orders service images.
 *
 * - Removes blank URLs
 * - Rejects invalid URLs
 * - Enforces the image limit
 * - Re-numbers sortOrder from 0
 * - Guarantees exactly ONE cover image
 */
const normalizeImages = (images: ServiceImageInput[]) => {
  const cleaned = images
    .map((image) => ({
      ...image,
      url: image.url?.trim() ?? "",
    }))
    .filter((image) => image.url.length > 0);

  if (cleaned.length > MAX_SERVICE_IMAGES) {
    throw new Error(
      `A service can have at most ${MAX_SERVICE_IMAGES} images`
    );
  }

  cleaned.forEach((image) => {
    if (!isValidHttpUrl(image.url)) {
      throw new Error(`Invalid image URL: ${image.url}`);
    }
  });

  const coverIndex = Math.max(
    0,
    cleaned.findIndex((image) => image.isCover)
  );

  return cleaned.map((image, index) => ({
    url: image.url,
    sortOrder: index,
    isCover: index === coverIndex,
  }));
};

/* ---------------------- Slugs ---------------------- */

/**
 * Converts a name into a URL-safe slug.
 */
const slugify = (value: string): string => {
  const slug = value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 200);

  return slug || "provider";
};

/**
 * Generates a unique provider slug.
 *
 * "campus-cuts" -> "campus-cuts" -> "campus-cuts-4f2a" ...
 * The unique index on the column is still the final guard against
 * a concurrent insert.
 */
const generateUniqueProviderSlug = async (name: string): Promise<string> => {
  const base = slugify(name);

  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate =
      attempt === 0
        ? base
        : `${base}-${Math.random().toString(36).slice(2, 6)}`;

    const existing = await db.query.serviceProviders.findFirst({
      where: eq(serviceProviders.slug, candidate),
      columns: { id: true },
    });

    if (!existing) return candidate;
  }

  return `${base}-${Date.now().toString(36)}`;
};

/* ---------------------- Lookups & guards ---------------------- */

/**
 * Finds a (non-deleted) provider or throws.
 */
const findProviderOrThrow = async (
  id: string,
  includeDeleted = false
): Promise<TSelectServiceProvider> => {
  const provider = await db.query.serviceProviders.findFirst({
    where: includeDeleted
      ? eq(serviceProviders.id, id)
      : and(eq(serviceProviders.id, id), isNull(serviceProviders.deletedAt)),
  });

  if (!provider) {
    throw new Error("Service provider not found");
  }

  return provider;
};

/**
 * Finds a service (and the provider that owns it) or throws.
 *
 * Services have no deletedAt column. "removed" is the soft-delete
 * state, so removed services are hidden unless includeRemoved is true.
 * A service whose provider was soft-deleted is also hidden.
 */
const findServiceWithProviderOrThrow = async (
  id: string,
  includeRemoved = false
): Promise<{ service: TSelectService; provider: TSelectServiceProvider }> => {
  const service = await db.query.services.findFirst({
    where: includeRemoved
      ? eq(services.id, id)
      : and(eq(services.id, id), ne(services.status, "removed")),
  });

  if (!service) {
    throw new Error("Service not found");
  }

  const provider = await findProviderOrThrow(
    service.providerId,
    includeRemoved
  ).catch(() => {
    throw new Error("Service not found");
  });

  return { service, provider };
};

/**
 * Only the provider's owner or an admin may modify a provider
 * (and therefore its services).
 */
const assertProviderOwnerOrAdmin = (
  provider: TSelectServiceProvider,
  actor: ServiceActor
): void => {
  if (provider.ownerId !== actor.id && !isAdminActor(actor)) {
    throw new Error("You do not have permission to modify this provider");
  }
};

/**
 * Owners cannot edit suspended or removed providers.
 * Admins can edit anything.
 */
const assertProviderEditable = (
  provider: TSelectServiceProvider,
  actor: ServiceActor
): void => {
  if (isAdminActor(actor)) return;

  if (provider.status === "suspended") {
    throw new Error(
      "This provider has been suspended. Contact support to resolve it"
    );
  }

  if (provider.status === "removed") {
    throw new Error("A removed provider cannot be edited");
  }
};

/**
 * Owners cannot edit suspended or removed services.
 * Admins can edit anything.
 */
const assertServiceEditable = (
  service: TSelectService,
  actor: ServiceActor
): void => {
  if (isAdminActor(actor)) return;

  if (service.status === "suspended") {
    throw new Error(
      "This service has been suspended. Contact support to resolve it"
    );
  }

  if (service.status === "removed") {
    throw new Error("A removed service cannot be edited");
  }
};

/**
 * A provider's / service's category must exist, be active, be
 * approved (not a pending suggestion) and be a "service" category.
 */
const assertValidServiceCategory = async (
  categoryId: string
): Promise<void> => {
  const category = await db.query.categories.findFirst({
    where: eq(categories.id, categoryId),
    columns: {
      id: true,
      type: true,
      isActive: true,
      suggestionStatus: true,
    },
  });

  if (!category) {
    throw new Error("Category not found");
  }

  if (!category.isActive || category.suggestionStatus !== "approved") {
    throw new Error("This category is not currently available");
  }

  if (category.type !== "service") {
    throw new Error("Services can only be posted in service categories");
  }
};

/**
 * Resolves the category filter into a list of IDs
 * (the category plus all of its descendants by default).
 */
const resolveCategoryIds = async (filters: {
  categoryId?: string;
  includeSubcategories?: boolean;
}): Promise<string[] | undefined> => {
  if (!filters.categoryId) return undefined;

  if (filters.includeSubcategories === false) {
    return [filters.categoryId];
  }

  return getCategoryAndDescendantIdsService(filters.categoryId);
};

/* ---------------------- SQL fragments ---------------------- */

/**
 * Great-circle distance (km) between a point and a provider.
 * Parameters are cast to float8 so Postgres can resolve the
 * trig function overloads.
 */
const distanceKmSql = (latitude: number, longitude: number): SQL<number> => {
  return sql<number>`(6371 * acos(LEAST(1, GREATEST(-1,
    cos(radians(${latitude}::float8)) * cos(radians(${serviceProviders.latitude}::float8))
    * cos(radians(${serviceProviders.longitude}::float8) - radians(${longitude}::float8))
    + sin(radians(${latitude}::float8)) * sin(radians(${serviceProviders.latitude}::float8))
  ))))`;
};

/**
 * A service is publicly visible when:
 * - the service itself is active AND marked available, and
 * - its provider is active AND not soft-deleted.
 *
 * NOTE: services have no `providerStatus` column, so the provider
 * check is a correlated EXISTS sub-query. Suspending a provider
 * therefore hides all of its services instantly, with no cascade.
 */
const publicServiceVisibility = (): SQL => {
  return and(
    eq(services.status, "active"),
    eq(services.isActive, true),
    exists(
      db
        .select({ id: serviceProviders.id })
        .from(serviceProviders)
        .where(
          and(
            eq(serviceProviders.id, services.providerId),
            eq(serviceProviders.status, "active"),
            isNull(serviceProviders.deletedAt)
          )
        )
    )
  ) as SQL;
};

/** The owning provider's average rating (used for ordering). */
const providerRatingSql = sql`(SELECT ${serviceProviders.ratingAvg} FROM ${serviceProviders} WHERE ${serviceProviders.id} = ${services.providerId})`;

/* ---------------------- Query builders: providers ---------------------- */

/**
 * Builds reusable provider filters.
 *
 * Search / address use `ILIKE ... ESCAPE '\'` so `%` and `_`
 * in user input are matched literally.
 */
const buildProviderConditions = (
  filters: Partial<ListServiceProvidersFilters>,
  categoryIds?: string[]
): SQL[] => {
  const conditions: SQL[] = [];

  const {
    search,
    campusId,
    ownerId,
    status,
    isVerified,
    minRating,
    nearLatitude,
    nearLongitude,
    radiusKm,
    publicOnly,
    includeDeleted,
  } = filters;

  if (!includeDeleted) {
    conditions.push(isNull(serviceProviders.deletedAt));
  }

  if (search?.trim()) {
    const pattern = sqlPattern(search.trim());

    const searchCondition = or(
      sql`${serviceProviders.name} ILIKE ${pattern} ESCAPE '\\'`,
      sql`${serviceProviders.description} ILIKE ${pattern} ESCAPE '\\'`,
      sql`${serviceProviders.address} ILIKE ${pattern} ESCAPE '\\'`
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (campusId) {
    conditions.push(eq(serviceProviders.campusId, campusId));
  }

  if (categoryIds && categoryIds.length > 0) {
    conditions.push(inArray(serviceProviders.categoryId, categoryIds));
  }

  if (ownerId) {
    conditions.push(eq(serviceProviders.ownerId, ownerId));
  }

  if (status) {
    conditions.push(inArray(serviceProviders.status, toArray(status)));
  }

  if (publicOnly) {
    conditions.push(eq(serviceProviders.status, "active"));
  }

  if (isVerified !== undefined) {
    conditions.push(eq(serviceProviders.isVerified, isVerified));
  }

  if (minRating !== undefined) {
    conditions.push(gte(serviceProviders.ratingAvg, String(minRating)));
  }

  if (
    nearLatitude !== undefined &&
    nearLongitude !== undefined &&
    radiusKm !== undefined
  ) {
    conditions.push(isNotNull(serviceProviders.latitude));
    conditions.push(isNotNull(serviceProviders.longitude));
    conditions.push(sql`${distanceKmSql(nearLatitude, nearLongitude)} <= ${radiusKm}`);
  }

  return conditions;
};

const getProviderOrderBy = (
  filters: Partial<ListServiceProvidersFilters>
): SQL[] => {
  const hasGeo =
    filters.nearLatitude !== undefined && filters.nearLongitude !== undefined;

  const sortBy: ServiceProviderSortBy =
    filters.sortBy === "distance" && !hasGeo
      ? "createdAt"
      : filters.sortBy ?? "createdAt";

  const direction =
    filters.sortOrder ??
    (sortBy === "name" || sortBy === "distance" ? "asc" : "desc");

  const orderBy: SQL[] = [];

  if (filters.verifiedFirst) {
    orderBy.push(desc(serviceProviders.isVerified));
  }

  if (sortBy === "distance" && hasGeo) {
    const distance = distanceKmSql(
      filters.nearLatitude as number,
      filters.nearLongitude as number
    );
    orderBy.push(direction === "asc" ? asc(distance) : desc(distance));
  } else {
    const columns = {
      createdAt: serviceProviders.createdAt,
      updatedAt: serviceProviders.updatedAt,
      name: serviceProviders.name,
      ratingAvg: serviceProviders.ratingAvg,
      ratingCount: serviceProviders.ratingCount,
      viewCount: serviceProviders.viewCount,
    };

    const column =
      columns[sortBy as keyof typeof columns] ?? serviceProviders.createdAt;

    orderBy.push(direction === "asc" ? asc(column) : desc(column));
  }

  if (sortBy !== "createdAt") {
    orderBy.push(desc(serviceProviders.createdAt));
  }

  return orderBy;
};

/**
 * Loads provider cards (category and campus).
 */
const findProviderCards = (
  where: SQL | undefined,
  orderBy: SQL[],
  limit?: number,
  offset?: number
): Promise<ServiceProviderCard[]> => {
  return db.query.serviceProviders.findMany({
    where,
    orderBy,
    limit,
    offset,
    with: {
      category: { columns: categorySummaryColumns },
      campus: { columns: campusSummaryColumns },
    },
  });
};

/**
 * Loads one provider with owner, campus, category and services.
 *
 * `servicesWhere` decides which services come back:
 * - public callers: active + available only
 * - owners / admins: every non-removed service
 */
const findProviderDetails = (
  where: SQL | undefined,
  servicesWhere: SQL | undefined
): Promise<ServiceProviderDetails | undefined> => {
  return db.query.serviceProviders.findFirst({
    where,
    with: {
      owner: { columns: ownerSummaryColumns },
      campus: { columns: campusSummaryColumns },
      category: { columns: categorySummaryColumns },
      services: {
        where: servicesWhere,
        orderBy: [desc(services.createdAt)],
        limit: MAX_SERVICES_PER_PROVIDER,
      },
    },
  });
};

const PUBLIC_PROVIDER_SERVICES_WHERE = (): SQL =>
  and(eq(services.status, "active"), eq(services.isActive, true)) as SQL;

const OWNER_PROVIDER_SERVICES_WHERE = (): SQL => ne(services.status, "removed");

/* ---------------------- Query builders: services ---------------------- */

/**
 * Builds reusable service filters.
 */
const buildServiceConditions = (
  filters: Partial<ListServicesFilters>,
  categoryIds?: string[]
): SQL[] => {
  const conditions: SQL[] = [];

  const {
    search,
    campusId,
    providerId,
    ownerId,
    status,
    isActive,
    minPriceKes,
    maxPriceKes,
    includeUnpriced,
    pricingUnit,
    providerVerified,
    minProviderRating,
    createdAfter,
    excludeId,
    publicOnly,
    includeRemoved,
  } = filters;

  if (!includeRemoved) {
    conditions.push(ne(services.status, "removed"));
  }

  if (publicOnly) {
    conditions.push(publicServiceVisibility());
  }

  if (search?.trim()) {
    const pattern = sqlPattern(search.trim());

    const searchCondition = or(
      sql`${services.title} ILIKE ${pattern} ESCAPE '\\'`,
      sql`${services.description} ILIKE ${pattern} ESCAPE '\\'`,
      exists(
        db
          .select({ id: serviceProviders.id })
          .from(serviceProviders)
          .where(
            and(
              eq(serviceProviders.id, services.providerId),
              sql`${serviceProviders.name} ILIKE ${pattern} ESCAPE '\\'`
            )
          )
      )
    );

    if (searchCondition) {
      conditions.push(searchCondition);
    }
  }

  if (campusId) {
    conditions.push(eq(services.campusId, campusId));
  }

  if (categoryIds && categoryIds.length > 0) {
    conditions.push(inArray(services.categoryId, categoryIds));
  }

  if (providerId) {
    conditions.push(eq(services.providerId, providerId));
  }

  if (ownerId) {
    conditions.push(
      exists(
        db
          .select({ id: serviceProviders.id })
          .from(serviceProviders)
          .where(
            and(
              eq(serviceProviders.id, services.providerId),
              eq(serviceProviders.ownerId, ownerId)
            )
          )
      )
    );
  }

  if (status) {
    conditions.push(inArray(services.status, toArray(status)));
  }

  if (isActive !== undefined) {
    conditions.push(eq(services.isActive, isActive));
  }

  // Price OVERLAP: the service's [min, max] must intersect the
  // requested [minPriceKes, maxPriceKes]. A service with only one
  // price bound is treated as a fixed price.
  if (minPriceKes !== undefined || maxPriceKes !== undefined) {
    const priceParts: SQL[] = [];

    if (minPriceKes !== undefined) {
      priceParts.push(
        sql`COALESCE(${services.priceMaxKes}, ${services.priceMinKes}) >= ${minPriceKes}`
      );
    }

    if (maxPriceKes !== undefined) {
      priceParts.push(
        sql`COALESCE(${services.priceMinKes}, ${services.priceMaxKes}) <= ${maxPriceKes}`
      );
    }

    const priceCondition = and(...priceParts) as SQL;

    if (includeUnpriced) {
      const unpriced = and(
        isNull(services.priceMinKes),
        isNull(services.priceMaxKes)
      ) as SQL;
      conditions.push(or(priceCondition, unpriced) as SQL);
    } else {
      conditions.push(priceCondition);
    }
  }

  if (pricingUnit?.trim()) {
    conditions.push(eq(services.pricingUnit, pricingUnit.trim()));
  }

  if (providerVerified !== undefined || minProviderRating !== undefined) {
    const providerParts: SQL[] = [
      eq(serviceProviders.id, services.providerId),
    ];

    if (providerVerified !== undefined) {
      providerParts.push(eq(serviceProviders.isVerified, providerVerified));
    }

    if (minProviderRating !== undefined) {
      providerParts.push(
        gte(serviceProviders.ratingAvg, String(minProviderRating))
      );
    }

    conditions.push(
      exists(
        db
          .select({ id: serviceProviders.id })
          .from(serviceProviders)
          .where(and(...providerParts))
      )
    );
  }

  if (createdAfter) {
    conditions.push(gte(services.createdAt, createdAfter));
  }

  if (excludeId) {
    conditions.push(ne(services.id, excludeId));
  }

  return conditions;
};

const getServiceOrderBy = (filters: Partial<ListServicesFilters>): SQL[] => {
  const sortBy = filters.sortBy ?? "createdAt";

  const direction =
    filters.sortOrder ??
    (sortBy === "title" || sortBy === "priceMinKes" ? "asc" : "desc");

  const orderBy: SQL[] = [];

  if (sortBy === "priceMinKes") {
    // Unpriced ("contact for a quote") services always go last.
    orderBy.push(
      direction === "asc"
        ? sql`${services.priceMinKes} ASC NULLS LAST`
        : sql`${services.priceMinKes} DESC NULLS LAST`
    );
  } else if (sortBy === "providerRating") {
    orderBy.push(
      direction === "asc" ? asc(providerRatingSql) : desc(providerRatingSql)
    );
  } else {
    const columns = {
      createdAt: services.createdAt,
      updatedAt: services.updatedAt,
      title: services.title,
    };

    const column = columns[sortBy] ?? services.createdAt;
    orderBy.push(direction === "asc" ? asc(column) : desc(column));
  }

  if (sortBy !== "createdAt") {
    orderBy.push(desc(services.createdAt));
  }

  return orderBy;
};

/**
 * Loads service cards (provider, category and cover image).
 */
const findServiceCards = (
  where: SQL | undefined,
  orderBy: SQL[],
  limit?: number,
  offset?: number
): Promise<ServiceCard[]> => {
  return db.query.services.findMany({
    where,
    orderBy,
    limit,
    offset,
    with: {
      provider: { columns: providerSummaryColumns },
      category: { columns: categorySummaryColumns },
      images: {
        orderBy: [desc(serviceImages.isCover), asc(serviceImages.sortOrder)],
        limit: 1,
      },
    },
  });
};

/**
 * Loads one service with provider, campus, category and all images.
 */
const findServiceDetails = (
  where: SQL | undefined
): Promise<ServiceDetails | undefined> => {
  return db.query.services.findFirst({
    where,
    with: {
      provider: { columns: providerSummaryColumns },
      campus: { columns: campusSummaryColumns },
      category: { columns: categorySummaryColumns },
      images: {
        orderBy: [desc(serviceImages.isCover), asc(serviceImages.sortOrder)],
      },
    },
  });
};

/* =========================================================
   PROVIDER — CREATE
   ========================================================= */

/**
 * Creates a new service provider (a business / freelancer profile).
 *
 * Features:
 * - Validates name, description, contact details, URLs and coordinates.
 * - Checks the owner exists and is active.
 * - Checks the campus exists and is active.
 * - Non-admin owners can only create providers for their own campus.
 * - Checks the category is an active, approved "service" category.
 * - Limits providers per owner.
 * - Blocks a duplicate provider name for the same owner.
 * - Generates a unique URL slug.
 * - Defaults the business phone to the owner's phone.
 *
 * Status:
 * - "draft"   when requested
 * - "pending" by default (awaits admin approval)
 * - "active"  when options.autoApprove is true
 */
export const createServiceProviderService = async (
  payload: CreateServiceProviderPayload,
  options: CreateServiceProviderOptions
): Promise<ServiceProviderDetails> => {
  const name = cleanProviderName(payload.name);
  const description = cleanProviderDescription(payload.description);
  const phone = cleanPhone(payload.phone);
  const whatsapp = cleanPhone(payload.whatsapp);
  const email = cleanEmail(payload.email);
  const logoUrl = cleanOptionalUrl(payload.logoUrl, "logo");
  const coverUrl = cleanOptionalUrl(payload.coverUrl, "cover image");
  const address = cleanAddress(payload.address);
  const coordinates = cleanCoordinates(payload.latitude, payload.longitude);

  const owner = await db.query.users.findFirst({
    where: and(eq(users.id, payload.ownerId), isNull(users.deletedAt)),
    columns: {
      id: true,
      campusId: true,
      phone: true,
      isActive: true,
    },
  });

  if (!owner) {
    throw new Error("Owner not found");
  }

  if (!owner.isActive) {
    throw new Error("Your account is not active and cannot create providers");
  }

  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, payload.campusId),
    columns: { id: true, isActive: true },
  });

  if (!campus || !campus.isActive) {
    throw new Error("Campus not found or currently unavailable");
  }

  if (!isAdminActor(options.actor) && owner.campusId !== payload.campusId) {
    throw new Error("You can only create providers for your own campus");
  }

  if (payload.categoryId) {
    await assertValidServiceCategory(payload.categoryId);
  }

  const [ownedProviders] = await db
    .select({ total: count() })
    .from(serviceProviders)
    .where(
      and(
        eq(serviceProviders.ownerId, payload.ownerId),
        isNull(serviceProviders.deletedAt)
      )
    );

  if (Number(ownedProviders?.total ?? 0) >= MAX_PROVIDERS_PER_OWNER) {
    throw new Error(
      `You have reached the limit of ${MAX_PROVIDERS_PER_OWNER} provider profiles`
    );
  }

  const duplicate = await db.query.serviceProviders.findFirst({
    where: and(
      eq(serviceProviders.ownerId, payload.ownerId),
      sql`lower(${serviceProviders.name}) = lower(${name})`,
      isNull(serviceProviders.deletedAt)
    ),
    columns: { id: true },
  });

  if (duplicate) {
    throw new Error("You already have a provider profile with this name");
  }

  const requestedStatus = payload.status ?? "pending";

  const status: ServiceProviderStatus =
    requestedStatus === "pending" && options.autoApprove
      ? "active"
      : requestedStatus;

  const slug = await generateUniqueProviderSlug(name);

  const [created] = await db
    .insert(serviceProviders)
    .values({
      ownerId: payload.ownerId,
      campusId: payload.campusId,
      categoryId: payload.categoryId ?? null,
      name,
      slug,
      description: description ?? null,
      phone: phone ?? owner.phone,
      whatsapp: whatsapp ?? null,
      email: email ?? null,
      logoUrl: logoUrl ?? null,
      coverUrl: coverUrl ?? null,
      address: address ?? null,
      latitude: coordinates?.latitude ?? null,
      longitude: coordinates?.longitude ?? null,
      status,
    })
    .returning();

  if (!created) {
    throw new Error("Failed to create service provider");
  }

  const details = await findProviderDetails(
    eq(serviceProviders.id, created.id),
    OWNER_PROVIDER_SERVICES_WHERE()
  );

  if (!details) {
    throw new Error("Failed to load the created service provider");
  }

  return details;
};

/* =========================================================
   PROVIDER — READ
   ========================================================= */

/**
 * Retrieves a plain provider row by UUID.
 *
 * Excludes soft-deleted providers unless includeDeleted is true.
 */
export const getServiceProviderByIdService = async (
  id: string,
  includeDeleted = false
): Promise<TSelectServiceProvider | undefined> => {
  return db.query.serviceProviders.findFirst({
    where: includeDeleted
      ? eq(serviceProviders.id, id)
      : and(eq(serviceProviders.id, id), isNull(serviceProviders.deletedAt)),
  });
};

/**
 * Retrieves a plain provider row by slug.
 */
export const getServiceProviderBySlugService = async (
  slug: string
): Promise<TSelectServiceProvider | undefined> => {
  return db.query.serviceProviders.findFirst({
    where: and(
      eq(serviceProviders.slug, slug.trim().toLowerCase()),
      isNull(serviceProviders.deletedAt)
    ),
  });
};

/**
 * Retrieves full provider details for the public (by UUID).
 *
 * Only ACTIVE providers are visible, and only their active +
 * available services are returned.
 */
export const getPublicServiceProviderDetailsByIdService = async (
  id: string
): Promise<ServiceProviderDetails | undefined> => {
  return findProviderDetails(
    and(
      eq(serviceProviders.id, id),
      eq(serviceProviders.status, "active"),
      isNull(serviceProviders.deletedAt)
    ),
    PUBLIC_PROVIDER_SERVICES_WHERE()
  );
};

/**
 * Retrieves full provider details for the public (by slug).
 *
 * Powers friendly URLs such as /services/campus-cuts.
 */
export const getPublicServiceProviderDetailsBySlugService = async (
  slug: string
): Promise<ServiceProviderDetails | undefined> => {
  return findProviderDetails(
    and(
      eq(serviceProviders.slug, slug.trim().toLowerCase()),
      eq(serviceProviders.status, "active"),
      isNull(serviceProviders.deletedAt)
    ),
    PUBLIC_PROVIDER_SERVICES_WHERE()
  );
};

/**
 * Retrieves full provider details for the provider's owner.
 *
 * Admins can open any provider; owners only their own.
 * Includes every status and every non-removed service.
 */
export const getServiceProviderDetailsForActorService = async (
  id: string,
  actor: ServiceActor
): Promise<ServiceProviderDetails> => {
  const details = await findProviderDetails(
    and(eq(serviceProviders.id, id), isNull(serviceProviders.deletedAt)),
    OWNER_PROVIDER_SERVICES_WHERE()
  );

  if (!details) {
    throw new Error("Service provider not found");
  }

  if (details.ownerId !== actor.id && !isAdminActor(actor)) {
    throw new Error("You do not have permission to view this provider");
  }

  return details;
};

/**
 * Retrieves several public provider cards by ID.
 *
 * Keeps the order of the IDs you pass in.
 */
export const getServiceProvidersByIdsService = async (
  ids: string[],
  publicOnly = true
): Promise<ServiceProviderCard[]> => {
  const uniqueIds = [...new Set(ids)].slice(0, 100);

  if (uniqueIds.length === 0) {
    return [];
  }

  const conditions: SQL[] = [
    inArray(serviceProviders.id, uniqueIds),
    isNull(serviceProviders.deletedAt),
  ];

  if (publicOnly) {
    conditions.push(eq(serviceProviders.status, "active"));
  }

  const rows = await findProviderCards(and(...conditions), [
    desc(serviceProviders.createdAt),
  ]);

  const rowMap = new Map(rows.map((row) => [row.id, row]));

  return uniqueIds
    .map((id) => rowMap.get(id))
    .filter((row): row is ServiceProviderCard => Boolean(row));
};

/**
 * Increments a provider's view counter.
 *
 * - Atomic (no read-modify-write race).
 * - Only counts publicly visible providers.
 * - Does not count the owner viewing their own page.
 *
 * (Individual services have no view counter in the schema.)
 */
export const incrementServiceProviderViewCountService = async (
  id: string,
  viewerId?: string
): Promise<boolean> => {
  const conditions: SQL[] = [
    eq(serviceProviders.id, id),
    eq(serviceProviders.status, "active"),
    isNull(serviceProviders.deletedAt),
  ];

  if (viewerId) {
    conditions.push(ne(serviceProviders.ownerId, viewerId));
  }

  const result = await db
    .update(serviceProviders)
    .set({
      viewCount: sql`${serviceProviders.viewCount} + 1`,
    })
    .where(and(...conditions))
    .returning({ id: serviceProviders.id });

  return result.length > 0;
};

/* =========================================================
   PROVIDER — LIST / SEARCH / FILTER / PAGINATION
   ========================================================= */

/**
 * Retrieves providers with:
 *
 * - Search by name, description or address
 * - Campus filtering
 * - Category filtering (including child categories)
 * - Owner, status, verified and minimum-rating filtering
 * - "Near me" radius search with distance sorting
 * - Pagination
 * - Sorting (with optional verified-first ordering)
 *
 * Returns provider cards (category and campus).
 *
 * Admins can retrieve every status.
 * Public endpoints should use getPublicServiceProvidersService.
 */
export const listServiceProvidersService = async (
  filters: ListServiceProvidersFilters = {}
): Promise<PaginatedServiceProviders> => {
  const { page, limit, offset } = normalizePagination(
    filters.page,
    filters.limit
  );

  const hasSomeGeo =
    filters.nearLatitude !== undefined ||
    filters.nearLongitude !== undefined ||
    filters.radiusKm !== undefined;

  if (
    hasSomeGeo &&
    (filters.nearLatitude === undefined ||
      filters.nearLongitude === undefined ||
      filters.radiusKm === undefined)
  ) {
    throw new Error(
      "nearLatitude, nearLongitude and radiusKm must be supplied together"
    );
  }

  if (filters.radiusKm !== undefined && !(filters.radiusKm > 0)) {
    throw new Error("radiusKm must be greater than 0");
  }

  const categoryIds = await resolveCategoryIds(filters);
  const conditions = buildProviderConditions(filters, categoryIds);
  const whereCondition = conditions.length > 0 ? and(...conditions) : undefined;

  const [data, totalResult] = await Promise.all([
    findProviderCards(whereCondition, getProviderOrderBy(filters), limit, offset),
    db.select({ total: count() }).from(serviceProviders).where(whereCondition),
  ]);

  const total = Number(totalResult[0]?.total ?? 0);

  return {
    data,
    pagination: buildPagination(page, limit, total),
  };
};

/**
 * Retrieves the public provider directory.
 *
 * Only ACTIVE providers. Verified providers first by default.
 */
export const getPublicServiceProvidersService = async (
  filters: Omit<
    ListServiceProvidersFilters,
    "status" | "publicOnly" | "includeDeleted"
  > = {}
): Promise<PaginatedServiceProviders> => {
  return listServiceProvidersService({
    ...filters,
    status: "active",
    verifiedFirst: filters.verifiedFirst ?? true,
  });
};

/**
 * Searches the public provider directory.
 */
export const searchServiceProvidersService = async (
  search: string,
  filters: Omit<
    ListServiceProvidersFilters,
    "search" | "status" | "publicOnly" | "includeDeleted"
  > = {}
): Promise<PaginatedServiceProviders> => {
  if (!search.trim()) {
    throw new Error("Search term is required");
  }

  return listServiceProvidersService({
    ...filters,
    search,
    status: "active",
    includeDeleted: false,
    verifiedFirst: true,
  });
};

/**
 * Retrieves active providers for a campus.
 */
export const getServiceProvidersByCampusService = async (
  campusId: string,
  filters: Omit<
    ListServiceProvidersFilters,
    "campusId" | "status" | "publicOnly" | "includeDeleted"
  > = {}
): Promise<PaginatedServiceProviders> => {
  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, campusId),
    columns: { id: true },
  });

  if (!campus) {
    throw new Error("Campus not found");
  }

  return getPublicServiceProvidersService({ ...filters, campusId });
};

/**
 * Retrieves active providers in a category (and its child categories).
 */
export const getServiceProvidersByCategoryService = async (
  categoryId: string,
  filters: Omit<
    ListServiceProvidersFilters,
    "categoryId" | "status" | "publicOnly" | "includeDeleted"
  > = {}
): Promise<PaginatedServiceProviders> => {
  return getPublicServiceProvidersService({ ...filters, categoryId });
};

/**
 * Retrieves an owner's providers for their own dashboard.
 *
 * Includes every status except soft-deleted providers.
 */
export const getMyServiceProvidersService = async (
  ownerId: string,
  filters: Omit<ListServiceProvidersFilters, "ownerId" | "includeDeleted"> = {}
): Promise<PaginatedServiceProviders> => {
  return listServiceProvidersService({ ...filters, ownerId });
};

/**
 * Retrieves providers waiting for admin approval.
 *
 * Oldest first, so the longest-waiting providers are reviewed first.
 */
export const getPendingServiceProvidersService = async (
  filters: Omit<ListServiceProvidersFilters, "status" | "publicOnly"> = {}
): Promise<PaginatedServiceProviders> => {
  return listServiceProvidersService({
    ...filters,
    status: "pending",
    sortBy: "createdAt",
    sortOrder: "asc",
    verifiedFirst: false,
  });
};

/**
 * Retrieves top-rated verified providers.
 *
 * Useful for "Featured providers" carousels.
 * Requires at least `minRatingCount` ratings so one 5-star review
 * does not outrank a provider with 80 reviews.
 */
export const getFeaturedServiceProvidersService = async (
  campusId?: string,
  limit = 10,
  minRatingCount = 3
): Promise<ServiceProviderCard[]> => {
  const conditions: SQL[] = [
    isNull(serviceProviders.deletedAt),
    eq(serviceProviders.status, "active"),
    eq(serviceProviders.isVerified, true),
    gte(serviceProviders.ratingCount, minRatingCount),
  ];

  if (campusId) {
    conditions.push(eq(serviceProviders.campusId, campusId));
  }

  return findProviderCards(
    and(...conditions),
    [
      desc(serviceProviders.ratingAvg),
      desc(serviceProviders.ratingCount),
      desc(serviceProviders.createdAt),
    ],
    Math.min(50, Math.max(1, limit))
  );
};

/**
 * Retrieves the newest active providers.
 */
export const getLatestServiceProvidersService = async (
  campusId?: string,
  limit = 12
): Promise<ServiceProviderCard[]> => {
  const result = await listServiceProvidersService({
    campusId,
    status: "active",
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: Math.min(50, Math.max(1, limit)),
    page: 1,
  });

  return result.data;
};

/* =========================================================
   PROVIDER — UPDATE
   ========================================================= */

/**
 * Updates provider information.
 *
 * Supports:
 * - Name (slug stays stable so shared links keep working)
 * - Description, category, address and coordinates
 * - Phone / WhatsApp / email
 * - Logo and cover images
 *
 * Prevents:
 * - Updating a nonexistent provider.
 * - Editing a provider you do not own (unless admin).
 * - Editing suspended or removed providers (unless admin).
 * - Changing protected fields (owner, campus, status, verification, counters).
 *
 * Side effects (owners only):
 * - Renaming a VERIFIED provider removes its verified badge, so a
 *   verified name can't be swapped for something else.
 * - With options.requireReapproval, changing the name, description
 *   or category of an ACTIVE provider sends it back to "pending".
 */
export const updateServiceProviderService = async (
  id: string,
  actor: ServiceActor,
  updates: UpdateServiceProviderPayload,
  options: UpdateServiceProviderOptions = {}
): Promise<ServiceProviderDetails> => {
  const provider = await findProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);
  assertProviderEditable(provider, actor);

  if (Object.keys(updates).length === 0) {
    throw new Error("No provider information provided for update");
  }

  const changes: Partial<TInsertServiceProvider> = {};

  if (updates.name !== undefined) {
    const name = cleanProviderName(updates.name);

    if (name.toLowerCase() !== provider.name.toLowerCase()) {
      const duplicate = await db.query.serviceProviders.findFirst({
        where: and(
          eq(serviceProviders.ownerId, provider.ownerId),
          sql`lower(${serviceProviders.name}) = lower(${name})`,
          isNull(serviceProviders.deletedAt),
          ne(serviceProviders.id, id)
        ),
        columns: { id: true },
      });

      if (duplicate) {
        throw new Error("You already have a provider profile with this name");
      }
    }

    changes.name = name;
  }

  const description = cleanProviderDescription(updates.description);
  if (description !== undefined) changes.description = description;

  if (updates.categoryId !== undefined) {
    if (updates.categoryId !== null) {
      await assertValidServiceCategory(updates.categoryId);
    }
    changes.categoryId = updates.categoryId;
  }

  const phone = cleanPhone(updates.phone);
  if (phone !== undefined) changes.phone = phone;

  const whatsapp = cleanPhone(updates.whatsapp);
  if (whatsapp !== undefined) changes.whatsapp = whatsapp;

  const email = cleanEmail(updates.email);
  if (email !== undefined) changes.email = email;

  const logoUrl = cleanOptionalUrl(updates.logoUrl, "logo");
  if (logoUrl !== undefined) changes.logoUrl = logoUrl;

  const coverUrl = cleanOptionalUrl(updates.coverUrl, "cover image");
  if (coverUrl !== undefined) changes.coverUrl = coverUrl;

  const address = cleanAddress(updates.address);
  if (address !== undefined) changes.address = address;

  const coordinates = cleanCoordinates(updates.latitude, updates.longitude);
  if (coordinates) {
    changes.latitude = coordinates.latitude;
    changes.longitude = coordinates.longitude;
  }

  const nameChanged =
    changes.name !== undefined && changes.name !== provider.name;

  const contentChanged =
    nameChanged ||
    (changes.description !== undefined &&
      changes.description !== provider.description) ||
    (changes.categoryId !== undefined &&
      changes.categoryId !== provider.categoryId);

  const ownerEdit = !isAdminActor(actor);

  if (ownerEdit && nameChanged && provider.isVerified) {
    changes.isVerified = false;
  }

  if (
    options.requireReapproval &&
    ownerEdit &&
    provider.status === "active" &&
    contentChanged
  ) {
    changes.status = "pending";
  }

  const [updated] = await db
    .update(serviceProviders)
    .set(changes)
    .where(eq(serviceProviders.id, id))
    .returning();

  if (!updated) {
    throw new Error("Failed to update service provider");
  }

  const details = await findProviderDetails(
    eq(serviceProviders.id, id),
    OWNER_PROVIDER_SERVICES_WHERE()
  );

  if (!details) {
    throw new Error("Failed to load the updated service provider");
  }

  return details;
};

/* =========================================================
   PROVIDER — STATUS MANAGEMENT
   ========================================================= */

/**
 * Changes a provider's status.
 *
 * Owners may only make the transitions in OWNER_STATUS_TRANSITIONS:
 *   draft   -> pending
 *   pending -> draft
 *   active  -> draft
 *
 * Admins may move a provider to any other status.
 *
 * Side effects:
 * - When an admin moderates someone else's provider, an entry is
 *   written to admin_audit_logs (with the reason).
 * - With options.autoApprove, "pending" becomes "active".
 * - A provider that is not active hides all of its services from
 *   the public automatically (see publicServiceVisibility).
 */
export const changeServiceProviderStatusService = async (
  id: string,
  newStatus: ServiceProviderStatus,
  actor: ServiceActor,
  options: ChangeServiceStatusOptions = {}
): Promise<TSelectServiceProvider> => {
  const provider = await findProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);

  if (provider.status === newStatus) {
    throw new Error(`This provider is already ${newStatus}`);
  }

  const admin = isAdminActor(actor);

  if (!admin && !OWNER_STATUS_TRANSITIONS[provider.status].includes(newStatus)) {
    throw new Error(
      `A ${provider.status} provider cannot be changed to ${newStatus}`
    );
  }

  const targetStatus: ServiceProviderStatus =
    newStatus === "pending" && options.autoApprove ? "active" : newStatus;

  const shouldAudit = admin && provider.ownerId !== actor.id;

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(serviceProviders)
      .set({ status: targetStatus })
      .where(eq(serviceProviders.id, id))
      .returning();

    if (!updated) {
      throw new Error("Failed to update provider status");
    }

    if (shouldAudit) {
      await recordAdminAction(
        tx,
        actor.id,
        `service_provider.${targetStatus}`,
        "service_provider",
        id,
        {
          previousStatus: provider.status,
          reason: options.reason ?? null,
        }
      );
    }

    return updated;
  });
};

/**
 * Sends a draft provider for admin approval (draft -> pending).
 */
export const submitServiceProviderForReviewService = async (
  id: string,
  actor: ServiceActor,
  options: { autoApprove?: boolean } = {}
): Promise<TSelectServiceProvider> => {
  const provider = await findProviderOrThrow(id);

  if (provider.status !== "draft") {
    throw new Error("Only draft providers can be submitted for review");
  }

  return changeServiceProviderStatusService(id, "pending", actor, options);
};

/**
 * Takes an active provider offline (active -> draft).
 */
export const unpublishServiceProviderService = async (
  id: string,
  actor: ServiceActor
): Promise<TSelectServiceProvider> => {
  const provider = await findProviderOrThrow(id);

  if (provider.status !== "active") {
    throw new Error("Only active providers can be unpublished");
  }

  return changeServiceProviderStatusService(id, "draft", actor);
};

/**
 * Approves a pending provider (admin only).
 */
export const approveServiceProviderService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const provider = await findProviderOrThrow(id);

  if (provider.status !== "pending") {
    throw new Error("Only pending providers can be approved");
  }

  return changeServiceProviderStatusService(id, "active", admin);
};

/**
 * Rejects a pending provider (admin only).
 *
 * A reason is required. It is stored in the audit log.
 */
export const rejectServiceProviderService = async (
  id: string,
  admin: ServiceActor,
  reason: string
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const cleanReason = requireReason(reason, "reject a provider");
  const provider = await findProviderOrThrow(id);

  if (provider.status !== "pending") {
    throw new Error("Only pending providers can be rejected");
  }

  return changeServiceProviderStatusService(id, "removed", admin, {
    reason: cleanReason,
  });
};

/**
 * Suspends an active provider (admin only).
 *
 * All of its services disappear from public results until it is
 * reinstated. A reason is required.
 */
export const suspendServiceProviderService = async (
  id: string,
  admin: ServiceActor,
  reason: string
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const cleanReason = requireReason(reason, "suspend a provider");
  const provider = await findProviderOrThrow(id);

  if (provider.status !== "active") {
    throw new Error("Only active providers can be suspended");
  }

  return changeServiceProviderStatusService(id, "suspended", admin, {
    reason: cleanReason,
  });
};

/**
 * Reinstates a suspended provider (admin only).
 */
export const reinstateServiceProviderService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const provider = await findProviderOrThrow(id);

  if (provider.status !== "suspended") {
    throw new Error("Only suspended providers can be reinstated");
  }

  return changeServiceProviderStatusService(id, "active", admin, {
    reason: "Reinstated",
  });
};

/**
 * Approves many pending providers at once (admin only).
 *
 * Providers that are not pending (or do not exist) are skipped.
 * One audit-log entry is written per approved provider.
 */
export const approveServiceProvidersBulkService = async (
  ids: string[],
  admin: ServiceActor
): Promise<{ approved: number; ids: string[] }> => {
  assertAdmin(admin);

  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length === 0) {
    throw new Error("At least one provider ID is required");
  }

  if (uniqueIds.length > 100) {
    throw new Error("You cannot approve more than 100 providers at once");
  }

  return db.transaction(async (tx) => {
    const result = await tx
      .update(serviceProviders)
      .set({ status: "active" })
      .where(
        and(
          inArray(serviceProviders.id, uniqueIds),
          eq(serviceProviders.status, "pending"),
          isNull(serviceProviders.deletedAt)
        )
      )
      .returning({ id: serviceProviders.id });

    if (result.length > 0) {
      await tx.insert(adminAuditLogs).values(
        result.map((row) => ({
          adminId: admin.id,
          action: "service_provider.active",
          targetType: "service_provider",
          targetId: row.id,
          metadata: { previousStatus: "pending", bulk: true },
        }))
      );
    }

    return {
      approved: result.length,
      ids: result.map((row) => row.id),
    };
  });
};

/* =========================================================
   PROVIDER — VERIFICATION BADGE & RATING
   ========================================================= */

/**
 * Marks a provider as verified (admin only).
 *
 * Called after the provider's verification request (see the
 * verifications table) has been approved. Only active providers
 * can be verified.
 */
export const verifyServiceProviderService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const provider = await findProviderOrThrow(id);

  if (provider.status !== "active") {
    throw new Error("Only active providers can be verified");
  }

  if (provider.isVerified) {
    throw new Error("This provider is already verified");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(serviceProviders)
      .set({ isVerified: true })
      .where(eq(serviceProviders.id, id))
      .returning();

    if (!updated) {
      throw new Error("Failed to verify provider");
    }

    await recordAdminAction(tx, admin.id, "service_provider.verify", "service_provider", id);

    return updated;
  });
};

/**
 * Removes a provider's verified badge (admin only).
 */
export const unverifyServiceProviderService = async (
  id: string,
  admin: ServiceActor,
  reason?: string
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const provider = await findProviderOrThrow(id);

  if (!provider.isVerified) {
    throw new Error("This provider is not verified");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(serviceProviders)
      .set({ isVerified: false })
      .where(eq(serviceProviders.id, id))
      .returning();

    if (!updated) {
      throw new Error("Failed to remove verification");
    }

    await recordAdminAction(tx, admin.id, "service_provider.unverify", "service_provider", id, {
      reason: reason ?? null,
    });

    return updated;
  });
};

/**
 * Recalculates a provider's rating from PUBLISHED reviews on any of
 * its services.
 *
 * Call this from the reviews module whenever a service review is
 * created, hidden, removed or deleted. Recomputing from scratch
 * (instead of incrementing) keeps the numbers correct even when
 * reviews are edited or moderated.
 */
export const refreshServiceProviderRatingService = async (
  providerId: string
): Promise<TSelectServiceProvider> => {
  await findProviderOrThrow(providerId, true);

  const [aggregate] = await db
    .select({
      average: sql<string>`COALESCE(AVG(${reviews.rating}), 0)`,
      total: count(),
    })
    .from(reviews)
    .innerJoin(services, eq(reviews.serviceId, services.id))
    .where(
      and(
        eq(services.providerId, providerId),
        eq(reviews.status, "published")
      )
    );

  const [updated] = await db
    .update(serviceProviders)
    .set({
      ratingAvg: Number(aggregate?.average ?? 0).toFixed(2),
      ratingCount: Number(aggregate?.total ?? 0),
    })
    .where(eq(serviceProviders.id, providerId))
    .returning();

  if (!updated) {
    throw new Error("Failed to refresh provider rating");
  }

  return updated;
};

/* =========================================================
   PROVIDER — DELETE / RESTORE
   ========================================================= */

/**
 * Soft-deletes a provider.
 *
 * IMPORTANT:
 * Providers are referenced by services, reviews and reports, so they
 * are never physically removed here. The provider is marked "removed"
 * and deletedAt is set.
 *
 * Rules:
 * - Only the owner or an admin can delete.
 * - ALL of the provider's services are removed in the same
 *   transaction (status "removed", isActive false).
 * - When an admin deletes someone else's provider, an audit-log
 *   entry is recorded.
 */
export const deleteServiceProviderService = async (
  id: string,
  actor: ServiceActor,
  reason?: string
): Promise<TSelectServiceProvider> => {
  const provider = await findProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);

  const shouldAudit = isAdminActor(actor) && provider.ownerId !== actor.id;

  return db.transaction(async (tx) => {
    const [deleted] = await tx
      .update(serviceProviders)
      .set({ status: "removed", deletedAt: new Date() })
      .where(eq(serviceProviders.id, id))
      .returning();

    if (!deleted) {
      throw new Error("Failed to delete service provider");
    }

    await tx
      .update(services)
      .set({ status: "removed", isActive: false })
      .where(
        and(eq(services.providerId, id), ne(services.status, "removed"))
      );

    if (shouldAudit) {
      await recordAdminAction(tx, actor.id, "service_provider.remove", "service_provider", id, {
        previousStatus: provider.status,
        reason: reason ?? null,
      });
    }

    return deleted;
  });
};

/**
 * Restores a soft-deleted provider (admin only).
 *
 * The provider returns to "pending" so it is reviewed again.
 * Its services stay "removed" - the owner re-creates or an admin
 * restores the ones that should come back.
 */
export const restoreServiceProviderService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectServiceProvider> => {
  assertAdmin(admin);

  const provider = await findProviderOrThrow(id, true);

  if (!provider.deletedAt) {
    throw new Error("This provider has not been deleted");
  }

  return db.transaction(async (tx) => {
    const [restored] = await tx
      .update(serviceProviders)
      .set({ deletedAt: null, status: "pending" })
      .where(eq(serviceProviders.id, id))
      .returning();

    if (!restored) {
      throw new Error("Failed to restore service provider");
    }

    await recordAdminAction(tx, admin.id, "service_provider.restore", "service_provider", id);

    return restored;
  });
};

/* =========================================================
   SERVICE — CREATE
   ========================================================= */

/**
 * Creates a new service under a provider, together with its images.
 *
 * Features:
 * - Validates title, description, price range and pricing unit.
 * - Checks the provider exists, is owned by the actor (or actor is
 *   admin) and is not suspended / removed.
 * - The campus is inherited from the provider.
 * - Checks the category is an active, approved "service" category.
 * - Limits services per provider.
 * - Blocks a duplicate title under the same provider.
 * - Saves the service and images in ONE transaction.
 * - Guarantees exactly one cover image.
 *
 * Status:
 * - "draft"   when requested
 * - "pending" by default (awaits admin approval)
 * - "active"  when options.autoApprove is true AND the provider is
 *             already active (otherwise it stays "pending")
 */
export const createServiceService = async (
  payload: CreateServicePayload,
  images: ServiceImageInput[] = [],
  options: CreateServiceOptions
): Promise<ServiceDetails> => {
  const title = cleanServiceTitle(payload.title);
  const description = cleanServiceDescription(payload.description);
  const priceMinKes = cleanOptionalPrice(payload.priceMinKes, "Minimum price");
  const priceMaxKes = cleanOptionalPrice(payload.priceMaxKes, "Maximum price");
  const pricingUnit = cleanPricingUnit(payload.pricingUnit);
  const normalizedImages = normalizeImages(images);

  assertValidPriceRange(priceMinKes, priceMaxKes);

  const provider = await findProviderOrThrow(payload.providerId);

  assertProviderOwnerOrAdmin(provider, options.actor);

  if (provider.status === "suspended" || provider.status === "removed") {
    throw new Error(
      `Services cannot be added to a ${provider.status} provider`
    );
  }

  if (payload.categoryId) {
    await assertValidServiceCategory(payload.categoryId);
  }

  const [openServices] = await db
    .select({ total: count() })
    .from(services)
    .where(
      and(
        eq(services.providerId, payload.providerId),
        ne(services.status, "removed")
      )
    );

  if (Number(openServices?.total ?? 0) >= MAX_SERVICES_PER_PROVIDER) {
    throw new Error(
      `This provider has reached the limit of ${MAX_SERVICES_PER_PROVIDER} services. Remove some before adding more`
    );
  }

  const duplicate = await db.query.services.findFirst({
    where: and(
      eq(services.providerId, payload.providerId),
      sql`lower(${services.title}) = lower(${title})`,
      inArray(services.status, OPEN_STATUSES)
    ),
    columns: { id: true },
  });

  if (duplicate) {
    throw new Error(
      "This provider already has a service with this title. Edit the existing service instead"
    );
  }

  const requestedStatus = payload.status ?? "pending";

  const canAutoPublish = Boolean(options.autoApprove) && provider.status === "active";

  const status: ServiceStatus =
    requestedStatus === "pending" && canAutoPublish ? "active" : requestedStatus;

  const created = await db.transaction(async (tx) => {
    const [newService] = await tx
      .insert(services)
      .values({
        providerId: payload.providerId,
        campusId: provider.campusId,
        categoryId: payload.categoryId ?? provider.categoryId ?? null,
        title,
        description,
        priceMinKes: priceMinKes ?? null,
        priceMaxKes: priceMaxKes ?? null,
        pricingUnit: pricingUnit ?? null,
        status,
      })
      .returning();

    if (!newService) {
      throw new Error("Failed to create service");
    }

    if (normalizedImages.length > 0) {
      await tx.insert(serviceImages).values(
        normalizedImages.map((image) => ({
          serviceId: newService.id,
          ...image,
        }))
      );
    }

    return newService;
  });

  const details = await findServiceDetails(eq(services.id, created.id));

  if (!details) {
    throw new Error("Failed to load the created service");
  }

  return details;
};

/* =========================================================
   SERVICE — READ BY ID
   ========================================================= */

/**
 * Retrieves a plain service row by UUID.
 *
 * Excludes removed services unless includeRemoved is true.
 */
export const getServiceByIdService = async (
  id: string,
  includeRemoved = false
): Promise<TSelectService | undefined> => {
  return db.query.services.findFirst({
    where: includeRemoved
      ? eq(services.id, id)
      : and(eq(services.id, id), ne(services.status, "removed")),
  });
};

/**
 * Retrieves full service details by UUID: provider, campus,
 * category and all images.
 *
 * Includes every status (admin / owner use).
 */
export const getServiceDetailsByIdService = async (
  id: string,
  includeRemoved = false
): Promise<ServiceDetails | undefined> => {
  return findServiceDetails(
    includeRemoved
      ? eq(services.id, id)
      : and(eq(services.id, id), ne(services.status, "removed"))
  );
};

/**
 * Retrieves full service details for the public.
 *
 * Only services that are active + available AND whose provider is
 * active and not deleted are visible.
 */
export const getPublicServiceDetailsByIdService = async (
  id: string
): Promise<ServiceDetails | undefined> => {
  return findServiceDetails(and(eq(services.id, id), publicServiceVisibility()));
};

/**
 * Retrieves full service details for the provider's owner.
 *
 * Admins can open any service; owners only their own.
 */
export const getServiceDetailsForActorService = async (
  id: string,
  actor: ServiceActor
): Promise<ServiceDetails> => {
  const { provider } = await findServiceWithProviderOrThrow(id);

  if (provider.ownerId !== actor.id && !isAdminActor(actor)) {
    throw new Error("You do not have permission to view this service");
  }

  const details = await findServiceDetails(eq(services.id, id));

  if (!details) {
    throw new Error("Service not found");
  }

  return details;
};

/**
 * Retrieves several public service cards by ID.
 *
 * Keeps the order of the IDs you pass in.
 */
export const getServicesByIdsService = async (
  ids: string[],
  publicOnly = true
): Promise<ServiceCard[]> => {
  const uniqueIds = [...new Set(ids)].slice(0, 100);

  if (uniqueIds.length === 0) {
    return [];
  }

  const conditions: SQL[] = [
    inArray(services.id, uniqueIds),
    ne(services.status, "removed"),
  ];

  if (publicOnly) {
    conditions.push(publicServiceVisibility());
  }

  const rows = await findServiceCards(and(...conditions), [
    desc(services.createdAt),
  ]);

  const rowMap = new Map(rows.map((row) => [row.id, row]));

  return uniqueIds
    .map((id) => rowMap.get(id))
    .filter((row): row is ServiceCard => Boolean(row));
};

/* =========================================================
   SERVICE — LIST / SEARCH / FILTER / PAGINATION
   ========================================================= */

/**
 * Retrieves services with:
 *
 * - Search by title, description or provider name
 * - Campus filtering
 * - Category filtering (including child categories)
 * - Provider / owner filtering
 * - Status and availability filtering
 * - Price-range OVERLAP filtering (optionally including unpriced)
 * - Provider verified / minimum-rating filtering
 * - Pagination
 * - Sorting (including by provider rating)
 *
 * Returns service cards (provider, category, cover image).
 *
 * Admins can retrieve every status.
 * Public endpoints should use getPublicServicesService.
 */
export const listServicesService = async (
  filters: ListServicesFilters = {}
): Promise<PaginatedServices> => {
  const { page, limit, offset } = normalizePagination(
    filters.page,
    filters.limit
  );

  if (
    filters.minPriceKes !== undefined &&
    filters.maxPriceKes !== undefined &&
    filters.minPriceKes > filters.maxPriceKes
  ) {
    throw new Error("Minimum price cannot be greater than maximum price");
  }

  const categoryIds = await resolveCategoryIds(filters);
  const conditions = buildServiceConditions(filters, categoryIds);
  const whereCondition = conditions.length > 0 ? and(...conditions) : undefined;

  const [data, totalResult] = await Promise.all([
    findServiceCards(whereCondition, getServiceOrderBy(filters), limit, offset),
    db.select({ total: count() }).from(services).where(whereCondition),
  ]);

  const total = Number(totalResult[0]?.total ?? 0);

  return {
    data,
    pagination: buildPagination(page, limit, total),
  };
};

/**
 * Retrieves the public services feed.
 *
 * Only services that are publicly visible
 * (see publicServiceVisibility).
 */
export const getPublicServicesService = async (
  filters: Omit<
    ListServicesFilters,
    "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  return listServicesService({
    ...filters,
    publicOnly: true,
  });
};

/**
 * Searches the public services feed.
 */
export const searchServicesService = async (
  search: string,
  filters: Omit<
    ListServicesFilters,
    "search" | "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  if (!search.trim()) {
    throw new Error("Search term is required");
  }

  return listServicesService({
    ...filters,
    search,
    publicOnly: true,
  });
};

/**
 * Retrieves public services for a campus.
 */
export const getServicesByCampusService = async (
  campusId: string,
  filters: Omit<
    ListServicesFilters,
    "campusId" | "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  const campus = await db.query.campuses.findFirst({
    where: eq(campuses.id, campusId),
    columns: { id: true },
  });

  if (!campus) {
    throw new Error("Campus not found");
  }

  return getPublicServicesService({ ...filters, campusId });
};

/**
 * Retrieves public services in a category (and its child categories).
 */
export const getServicesByCategoryService = async (
  categoryId: string,
  filters: Omit<
    ListServicesFilters,
    "categoryId" | "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  return getPublicServicesService({ ...filters, categoryId });
};

/**
 * Retrieves the public services of one provider
 * (provider profile page).
 */
export const getServicesByProviderService = async (
  providerId: string,
  filters: Omit<
    ListServicesFilters,
    "providerId" | "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  return getPublicServicesService({ ...filters, providerId });
};

/**
 * Retrieves an owner's services for their own dashboard.
 *
 * Includes every status except removed services.
 */
export const getMyServicesService = async (
  ownerId: string,
  filters: Omit<ListServicesFilters, "ownerId" | "includeRemoved"> = {}
): Promise<PaginatedServices> => {
  return listServicesService({ ...filters, ownerId });
};

/**
 * Retrieves services waiting for admin approval.
 *
 * Oldest first, so the longest-waiting services are reviewed first.
 */
export const getPendingServicesService = async (
  filters: Omit<ListServicesFilters, "status" | "publicOnly"> = {}
): Promise<PaginatedServices> => {
  return listServicesService({
    ...filters,
    status: "pending",
    sortBy: "createdAt",
    sortOrder: "asc",
  });
};

/**
 * Retrieves the newest public services.
 */
export const getLatestServicesService = async (
  campusId?: string,
  limit = 12
): Promise<ServiceCard[]> => {
  const result = await listServicesService({
    campusId,
    publicOnly: true,
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: Math.min(50, Math.max(1, limit)),
    page: 1,
  });

  return result.data;
};

/**
 * Retrieves services from the best-rated providers.
 *
 * Useful for "Top rated" carousels.
 */
export const getTopRatedServicesService = async (
  campusId?: string,
  limit = 12
): Promise<ServiceCard[]> => {
  const result = await listServicesService({
    campusId,
    publicOnly: true,
    minProviderRating: 4,
    sortBy: "providerRating",
    sortOrder: "desc",
    limit: Math.min(50, Math.max(1, limit)),
    page: 1,
  });

  return result.data;
};

/**
 * Retrieves services related to a given service.
 *
 * Same campus and same category, newest first, excluding the
 * service itself.
 *
 * If the same-campus pool has fewer than `limit` results, the gap
 * is filled with same-category services from other campuses so
 * small campuses do not get an empty "Related" row.
 */
export const getRelatedServicesService = async (
  serviceId: string,
  limit = 8
): Promise<ServiceCard[]> => {
  const { service } = await findServiceWithProviderOrThrow(serviceId);

  if (!service.categoryId) {
    return [];
  }

  const safeLimit = Math.min(24, Math.max(1, limit));

  const local = await listServicesService({
    campusId: service.campusId,
    categoryId: service.categoryId,
    includeSubcategories: false,
    publicOnly: true,
    excludeId: service.id,
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: safeLimit,
    page: 1,
  });

  if (local.data.length >= safeLimit) {
    return local.data;
  }

  const global = await listServicesService({
    categoryId: service.categoryId,
    includeSubcategories: false,
    publicOnly: true,
    excludeId: service.id,
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: safeLimit,
    page: 1,
  });

  const seen = new Set(local.data.map((item) => item.id));
  const filler = global.data
    .filter((item) => !seen.has(item.id))
    .slice(0, safeLimit - local.data.length);

  return [...local.data, ...filler];
};

/* =========================================================
   SERVICE — UPDATE
   ========================================================= */

/**
 * Updates service information.
 *
 * Supports:
 * - Title and description
 * - Category
 * - Price range and pricing unit
 *
 * Prevents:
 * - Updating a nonexistent service.
 * - Editing a service you do not own (unless admin).
 * - Editing suspended or removed services (unless admin).
 * - Changing protected fields (provider, campus, status, availability).
 * - A minimum price higher than the maximum price (the check uses
 *   the MERGED values, so updating only one bound is still validated).
 *
 * With options.requireReapproval, an owner who changes the title,
 * description or category of an ACTIVE service sends it back to
 * "pending" for re-approval.
 */
export const updateServiceService = async (
  id: string,
  actor: ServiceActor,
  updates: UpdateServicePayload,
  options: UpdateServiceOptions = {}
): Promise<ServiceDetails> => {
  const { service, provider } = await findServiceWithProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  if (Object.keys(updates).length === 0) {
    throw new Error("No service information provided for update");
  }

  const changes: Partial<TInsertService> = {};

  if (updates.title !== undefined) {
    const title = cleanServiceTitle(updates.title);

    if (title.toLowerCase() !== service.title.toLowerCase()) {
      const duplicate = await db.query.services.findFirst({
        where: and(
          eq(services.providerId, service.providerId),
          sql`lower(${services.title}) = lower(${title})`,
          inArray(services.status, OPEN_STATUSES),
          ne(services.id, id)
        ),
        columns: { id: true },
      });

      if (duplicate) {
        throw new Error("This provider already has a service with this title");
      }
    }

    changes.title = title;
  }

  if (updates.description !== undefined) {
    changes.description = cleanServiceDescription(updates.description);
  }

  if (updates.categoryId !== undefined) {
    if (updates.categoryId !== null) {
      await assertValidServiceCategory(updates.categoryId);
    }
    changes.categoryId = updates.categoryId;
  }

  const priceMinKes = cleanOptionalPrice(updates.priceMinKes, "Minimum price");
  if (priceMinKes !== undefined) changes.priceMinKes = priceMinKes;

  const priceMaxKes = cleanOptionalPrice(updates.priceMaxKes, "Maximum price");
  if (priceMaxKes !== undefined) changes.priceMaxKes = priceMaxKes;

  assertValidPriceRange(
    changes.priceMinKes !== undefined ? changes.priceMinKes : service.priceMinKes,
    changes.priceMaxKes !== undefined ? changes.priceMaxKes : service.priceMaxKes
  );

  const pricingUnit = cleanPricingUnit(updates.pricingUnit);
  if (pricingUnit !== undefined) changes.pricingUnit = pricingUnit;

  const contentChanged =
    (changes.title !== undefined && changes.title !== service.title) ||
    (changes.description !== undefined &&
      changes.description !== service.description) ||
  (changes.categoryId !== undefined &&
      changes.categoryId !== service.categoryId);

  if (
    options.requireReapproval &&
    !isAdminActor(actor) &&
    service.status === "active" &&
    contentChanged
  ) {
    changes.status = "pending";
  }

  const [updated] = await db
    .update(services)
    .set(changes)
    .where(eq(services.id, id))
    .returning();

  if (!updated) {
    throw new Error("Failed to update service");
  }

  const details = await findServiceDetails(eq(services.id, id));

  if (!details) {
    throw new Error("Failed to load the updated service");
  }

  return details;
};

/**
 * Updates only the price range of a service.
 *
 * Handy for quick "change my rates" actions.
 */
export const updateServicePriceService = async (
  id: string,
  actor: ServiceActor,
  prices: {
    priceMinKes: number | null;
    priceMaxKes: number | null;
    pricingUnit?: string | null;
  }
): Promise<TSelectService> => {
  const { service, provider } = await findServiceWithProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  const priceMinKes = cleanOptionalPrice(prices.priceMinKes, "Minimum price");
  const priceMaxKes = cleanOptionalPrice(prices.priceMaxKes, "Maximum price");

  assertValidPriceRange(priceMinKes, priceMaxKes);

  const changes: Partial<TInsertService> = {
    priceMinKes: priceMinKes ?? null,
    priceMaxKes: priceMaxKes ?? null,
  };

  const pricingUnit = cleanPricingUnit(prices.pricingUnit);
  if (pricingUnit !== undefined) changes.pricingUnit = pricingUnit;

  const [updated] = await db
    .update(services)
    .set(changes)
    .where(eq(services.id, id))
    .returning();

  if (!updated) {
    throw new Error("Failed to update service price");
  }

  return updated;
};

/**
 * Toggles a service's availability WITHOUT changing its moderation
 * status (for example "fully booked this week").
 *
 * Unavailable services stay approved but are hidden from the public.
 */
export const setServiceAvailabilityService = async (
  id: string,
  actor: ServiceActor,
  isActive: boolean
): Promise<TSelectService> => {
  const { service, provider } = await findServiceWithProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  if (service.isActive === isActive) {
    throw new Error(
      `This service is already ${isActive ? "available" : "unavailable"}`
    );
  }

  const [updated] = await db
    .update(services)
    .set({ isActive })
    .where(eq(services.id, id))
    .returning();

  if (!updated) {
    throw new Error("Failed to update service availability");
  }

  return updated;
};

/* =========================================================
   SERVICE — STATUS MANAGEMENT
   ========================================================= */

/**
 * Changes a service's status.
 *
 * Owners may only make the transitions in OWNER_STATUS_TRANSITIONS:
 *   draft   -> pending
 *   pending -> draft
 *   active  -> draft
 *
 * Admins may move a service to any other status.
 *
 * Rules:
 * - A service can only become ACTIVE when its provider is active.
 * - With options.autoApprove, "pending" becomes "active" only when
 *   the provider is active (otherwise it stays pending).
 * - Moving to "removed" also turns availability off.
 * - When an admin moderates someone else's service, an entry is
 *   written to admin_audit_logs (with the reason).
 */
export const changeServiceStatusService = async (
  id: string,
  newStatus: ServiceStatus,
  actor: ServiceActor,
  options: ChangeServiceStatusOptions = {}
): Promise<TSelectService> => {
  const { service, provider } = await findServiceWithProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);

  if (service.status === newStatus) {
    throw new Error(`This service is already ${newStatus}`);
  }

  const admin = isAdminActor(actor);

  if (!admin && !OWNER_STATUS_TRANSITIONS[service.status].includes(newStatus)) {
    throw new Error(
      `A ${service.status} service cannot be changed to ${newStatus}`
    );
  }

  const canAutoPublish =
    Boolean(options.autoApprove) && provider.status === "active";

  const targetStatus: ServiceStatus =
    newStatus === "pending" && canAutoPublish ? "active" : newStatus;

  if (targetStatus === "active" && provider.status !== "active") {
    throw new Error(
      "The service provider must be active before its services can be published"
    );
  }

  const changes: Partial<TInsertService> = { status: targetStatus };

  if (targetStatus === "removed") {
    changes.isActive = false;
  }

  const shouldAudit = admin && provider.ownerId !== actor.id;

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(services)
      .set(changes)
      .where(eq(services.id, id))
      .returning();

    if (!updated) {
      throw new Error("Failed to update service status");
    }

    if (shouldAudit) {
      await recordAdminAction(tx, actor.id, `service.${targetStatus}`, "service", id, {
        previousStatus: service.status,
        reason: options.reason ?? null,
      });
    }

    return updated;
  });
};

/**
 * Sends a draft service for admin approval (draft -> pending).
 */
export const submitServiceForReviewService = async (
  id: string,
  actor: ServiceActor,
  options: { autoApprove?: boolean } = {}
): Promise<TSelectService> => {
  const { service } = await findServiceWithProviderOrThrow(id);

  if (service.status !== "draft") {
    throw new Error("Only draft services can be submitted for review");
  }

  return changeServiceStatusService(id, "pending", actor, options);
};

/**
 * Takes an active service offline (active -> draft).
 */
export const unpublishServiceService = async (
  id: string,
  actor: ServiceActor
): Promise<TSelectService> => {
  const { service } = await findServiceWithProviderOrThrow(id);

  if (service.status !== "active") {
    throw new Error("Only active services can be unpublished");
  }

  return changeServiceStatusService(id, "draft", actor);
};

/**
 * Approves a pending service (admin only).
 *
 * The provider must already be active.
 */
export const approveServiceService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectService> => {
  assertAdmin(admin);

  const { service } = await findServiceWithProviderOrThrow(id);

  if (service.status !== "pending") {
    throw new Error("Only pending services can be approved");
  }

  return changeServiceStatusService(id, "active", admin);
};

/**
 * Rejects a pending service (admin only).
 *
 * A reason is required. It is stored in the audit log.
 */
export const rejectServiceService = async (
  id: string,
  admin: ServiceActor,
  reason: string
): Promise<TSelectService> => {
  assertAdmin(admin);

  const cleanReason = requireReason(reason, "reject a service");
  const { service } = await findServiceWithProviderOrThrow(id);

  if (service.status !== "pending") {
    throw new Error("Only pending services can be rejected");
  }

  return changeServiceStatusService(id, "removed", admin, {
    reason: cleanReason,
  });
};

/**
 * Suspends an active service (admin only). A reason is required.
 */
export const suspendServiceService = async (
  id: string,
  admin: ServiceActor,
  reason: string
): Promise<TSelectService> => {
  assertAdmin(admin);

  const cleanReason = requireReason(reason, "suspend a service");
  const { service } = await findServiceWithProviderOrThrow(id);

  if (service.status !== "active") {
    throw new Error("Only active services can be suspended");
  }

  return changeServiceStatusService(id, "suspended", admin, {
    reason: cleanReason,
  });
};

/**
 * Reinstates a suspended service (admin only).
 */
export const reinstateServiceService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectService> => {
  assertAdmin(admin);

  const { service } = await findServiceWithProviderOrThrow(id);

  if (service.status !== "suspended") {
    throw new Error("Only suspended services can be reinstated");
  }

  return changeServiceStatusService(id, "active", admin, {
    reason: "Reinstated",
  });
};

/**
 * Approves many pending services at once (admin only).
 *
 * Services are skipped when they are not pending, do not exist,
 * or belong to a provider that is not active. One audit-log entry
 * is written per approved service.
 */
export const approveServicesBulkService = async (
  ids: string[],
  admin: ServiceActor
): Promise<{ approved: number; ids: string[] }> => {
  assertAdmin(admin);

  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length === 0) {
    throw new Error("At least one service ID is required");
  }

  if (uniqueIds.length > 100) {
    throw new Error("You cannot approve more than 100 services at once");
  }

  return db.transaction(async (tx) => {
    const result = await tx
      .update(services)
      .set({ status: "active" })
      .where(
        and(
          inArray(services.id, uniqueIds),
          eq(services.status, "pending"),
          exists(
            db
              .select({ id: serviceProviders.id })
              .from(serviceProviders)
              .where(
                and(
                  eq(serviceProviders.id, services.providerId),
                  eq(serviceProviders.status, "active"),
                  isNull(serviceProviders.deletedAt)
                )
              )
          )
        )
      )
      .returning({ id: services.id });

    if (result.length > 0) {
      await tx.insert(adminAuditLogs).values(
        result.map((row) => ({
          adminId: admin.id,
          action: "service.active",
          targetType: "service",
          targetId: row.id,
          metadata: { previousStatus: "pending", bulk: true },
        }))
      );
    }

    return {
      approved: result.length,
      ids: result.map((row) => row.id),
    };
  });
};

/* =========================================================
   SERVICE — IMAGES
   ========================================================= */

/**
 * Retrieves a service's images (cover image first).
 */
export const getServiceImagesService = async (
  serviceId: string
): Promise<TSelectServiceImage[]> => {
  return db
    .select()
    .from(serviceImages)
    .where(eq(serviceImages.serviceId, serviceId))
    .orderBy(desc(serviceImages.isCover), asc(serviceImages.sortOrder));
};

/**
 * Adds images to an existing service.
 *
 * - Enforces the image limit.
 * - If an incoming image is flagged as the cover, it replaces the
 *   current cover.
 * - If the service has no cover yet, the first new image becomes it.
 */
export const addServiceImagesService = async (
  serviceId: string,
  actor: ServiceActor,
  images: ServiceImageInput[]
): Promise<TSelectServiceImage[]> => {
  const { service, provider } = await findServiceWithProviderOrThrow(serviceId);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  const incoming = images
    .map((image) => ({ ...image, url: image.url?.trim() ?? "" }))
    .filter((image) => image.url.length > 0);

  if (incoming.length === 0) {
    throw new Error("At least one image is required");
  }

  incoming.forEach((image) => {
    if (!isValidHttpUrl(image.url)) {
      throw new Error(`Invalid image URL: ${image.url}`);
    }
  });

  const existing = await getServiceImagesService(serviceId);

  if (existing.length + incoming.length > MAX_SERVICE_IMAGES) {
    throw new Error(
      `A service can have at most ${MAX_SERVICE_IMAGES} images (currently ${existing.length})`
    );
  }

  const hasCover = existing.some((image) => image.isCover);
  const incomingCoverIndex = incoming.findIndex((image) => image.isCover);
  const nextSortOrder =
    existing.length > 0
      ? Math.max(...existing.map((image) => image.sortOrder)) + 1
      : 0;

  await db.transaction(async (tx) => {
    if (incomingCoverIndex >= 0 && hasCover) {
      await tx
        .update(serviceImages)
        .set({ isCover: false })
        .where(eq(serviceImages.serviceId, serviceId));
    }

    await tx.insert(serviceImages).values(
      incoming.map((image, index) => ({
        serviceId,
        url: image.url,
        sortOrder: nextSortOrder + index,
        isCover:
          incomingCoverIndex >= 0
            ? index === incomingCoverIndex
            : !hasCover && index === 0,
      }))
    );
  });

  return getServiceImagesService(serviceId);
};

/**
 * Removes one image from a service.
 *
 * If the removed image was the cover, the next image becomes the cover.
 *
 * Returns the removed image so the controller can also delete the
 * file from storage (Cloudinary, S3, ...).
 */
export const removeServiceImageService = async (
  serviceId: string,
  imageId: string,
  actor: ServiceActor
): Promise<TSelectServiceImage> => {
  const { service, provider } = await findServiceWithProviderOrThrow(serviceId);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  const image = await db.query.serviceImages.findFirst({
    where: and(
      eq(serviceImages.id, imageId),
      eq(serviceImages.serviceId, serviceId)
    ),
  });

  if (!image) {
    throw new Error("Image not found");
  }

  await db.transaction(async (tx) => {
    await tx.delete(serviceImages).where(eq(serviceImages.id, imageId));

    if (image.isCover) {
      const [nextImage] = await tx
        .select()
        .from(serviceImages)
        .where(eq(serviceImages.serviceId, serviceId))
        .orderBy(asc(serviceImages.sortOrder))
        .limit(1);

      if (nextImage) {
        await tx
          .update(serviceImages)
          .set({ isCover: true })
          .where(eq(serviceImages.id, nextImage.id));
      }
    }
  });

  return image;
};

/**
 * Sets a service's cover image.
 */
export const setServiceCoverImageService = async (
  serviceId: string,
  imageId: string,
  actor: ServiceActor
): Promise<TSelectServiceImage[]> => {
  const { service, provider } = await findServiceWithProviderOrThrow(serviceId);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  const image = await db.query.serviceImages.findFirst({
    where: and(
      eq(serviceImages.id, imageId),
      eq(serviceImages.serviceId, serviceId)
    ),
    columns: { id: true },
  });

  if (!image) {
    throw new Error("Image not found");
  }

  await db.transaction(async (tx) => {
    await tx
      .update(serviceImages)
      .set({ isCover: false })
      .where(eq(serviceImages.serviceId, serviceId));

    await tx
      .update(serviceImages)
      .set({ isCover: true })
      .where(eq(serviceImages.id, imageId));
  });

  return getServiceImagesService(serviceId);
};

/**
 * Reorders a service's images.
 *
 * Every image ID must belong to the service.
 * Runs in a single transaction.
 */
export const reorderServiceImagesService = async (
  serviceId: string,
  actor: ServiceActor,
  items: ReorderServiceImageItem[]
): Promise<TSelectServiceImage[]> => {
  const { service, provider } = await findServiceWithProviderOrThrow(serviceId);

  assertProviderOwnerOrAdmin(provider, actor);
  assertServiceEditable(service, actor);

  if (items.length === 0) {
    throw new Error("No images provided for reordering");
  }

  const ids = items.map((item) => item.id);

  if (new Set(ids).size !== ids.length) {
    throw new Error("Duplicate image IDs are not allowed");
  }

  const existing = await db
    .select({ id: serviceImages.id })
    .from(serviceImages)
    .where(
      and(
        eq(serviceImages.serviceId, serviceId),
        inArray(serviceImages.id, ids)
      )
    );

  if (existing.length !== ids.length) {
    throw new Error("One or more images were not found on this service");
  }

  await db.transaction(async (tx) => {
    for (const item of items) {
      await tx
        .update(serviceImages)
        .set({ sortOrder: item.sortOrder })
        .where(eq(serviceImages.id, item.id));
    }
  });

  return getServiceImagesService(serviceId);
};

/* =========================================================
   SERVICE — DELETE / RESTORE
   ========================================================= */

/**
 * Soft-deletes a service.
 *
 * IMPORTANT:
 * Services are referenced by reviews and reports, so they are never
 * physically removed here. The service has no deletedAt column, so
 * "removed" status + isActive = false IS the soft delete.
 *
 * Rules:
 * - Only the provider's owner or an admin can delete.
 * - When an admin deletes someone else's service, an audit-log
 *   entry is recorded.
 */
export const deleteServiceService = async (
  id: string,
  actor: ServiceActor,
  reason?: string
): Promise<TSelectService> => {
  const { service, provider } = await findServiceWithProviderOrThrow(id);

  assertProviderOwnerOrAdmin(provider, actor);

  const shouldAudit = isAdminActor(actor) && provider.ownerId !== actor.id;

  return db.transaction(async (tx) => {
    const [deleted] = await tx
      .update(services)
      .set({ status: "removed", isActive: false })
      .where(eq(services.id, id))
      .returning();

    if (!deleted) {
      throw new Error("Failed to delete service");
    }

    if (shouldAudit) {
      await recordAdminAction(tx, actor.id, "service.remove", "service", id, {
        previousStatus: service.status,
        reason: reason ?? null,
      });
    }

    return deleted;
  });
};

/**
 * Restores a removed service (admin only).
 *
 * The service returns to "pending" so it is reviewed again.
 * Its provider must not be deleted.
 */
export const restoreServiceService = async (
  id: string,
  admin: ServiceActor
): Promise<TSelectService> => {
  assertAdmin(admin);

  const { service } = await findServiceWithProviderOrThrow(id, true);

  if (service.status !== "removed") {
    throw new Error("This service has not been removed");
  }

  const provider = await findProviderOrThrow(service.providerId);

  if (provider.status === "removed") {
    throw new Error("Restore the provider before restoring its services");
  }

  return db.transaction(async (tx) => {
    const [restored] = await tx
      .update(services)
      .set({ status: "pending", isActive: true })
      .where(eq(services.id, id))
      .returning();

    if (!restored) {
      throw new Error("Failed to restore service");
    }

    await recordAdminAction(tx, admin.id, "service.restore", "service", id);

    return restored;
  });
};

/**
 * Permanently deletes a removed service (admin only).
 *
 * Images, reviews and reports cascade per the schema rules. Because
 * reviews are deleted too, the provider's rating is recalculated.
 *
 * Returns the image URLs so the controller can also delete the
 * files from storage.
 */
export const permanentlyDeleteServiceService = async (
  id: string,
  admin: ServiceActor
): Promise<{ service: TSelectService; imageUrls: string[] }> => {
  assertAdmin(admin);

  const service = await db.query.services.findFirst({
    where: eq(services.id, id),
  });

  if (!service) {
    throw new Error("Service not found");
  }

  if (service.status !== "removed") {
    throw new Error(
      "Only removed services can be permanently deleted. Delete the service first"
    );
  }

  const images = await getServiceImagesService(id);

  const removed = await db.transaction(async (tx) => {
    const [row] = await tx
      .delete(services)
      .where(eq(services.id, id))
      .returning();

    if (!row) {
      throw new Error("Failed to permanently delete service");
    }

    await recordAdminAction(tx, admin.id, "service.permanent_delete", "service", id, {
      title: row.title,
      providerId: row.providerId,
    });

    return row;
  });

  await refreshServiceProviderRatingService(service.providerId);

  return {
    service: removed,
    imageUrls: images.map((image) => image.url),
  };
};

/* =========================================================
   CHECK EXISTENCE / OWNERSHIP
   ========================================================= */

/**
 * Checks whether a provider exists (and is not deleted).
 */
export const serviceProviderExistsService = async (
  id: string
): Promise<boolean> => {
  const provider = await db.query.serviceProviders.findFirst({
    where: and(eq(serviceProviders.id, id), isNull(serviceProviders.deletedAt)),
    columns: { id: true },
  });

  return Boolean(provider);
};

/**
 * Checks whether a service exists (and is not removed).
 */
export const serviceExistsService = async (id: string): Promise<boolean> => {
  const service = await db.query.services.findFirst({
    where: and(eq(services.id, id), ne(services.status, "removed")),
    columns: { id: true },
  });

  return Boolean(service);
};

/**
 * Checks whether a user owns a provider.
 */
export const isServiceProviderOwnerService = async (
  id: string,
  userId: string
): Promise<boolean> => {
  const provider = await db.query.serviceProviders.findFirst({
    where: and(
      eq(serviceProviders.id, id),
      eq(serviceProviders.ownerId, userId),
      isNull(serviceProviders.deletedAt)
    ),
    columns: { id: true },
  });

  return Boolean(provider);
};

/**
 * Checks whether a user owns a service (through its provider).
 */
export const isServiceOwnerService = async (
  id: string,
  userId: string
): Promise<boolean> => {
  const service = await db.query.services.findFirst({
    where: and(
      eq(services.id, id),
      ne(services.status, "removed"),
      exists(
        db
          .select({ id: serviceProviders.id })
          .from(serviceProviders)
          .where(
            and(
              eq(serviceProviders.id, services.providerId),
              eq(serviceProviders.ownerId, userId),
              isNull(serviceProviders.deletedAt)
            )
          )
      )
    ),
    columns: { id: true },
  });

  return Boolean(service);
};

/* =========================================================
   COUNT
   ========================================================= */

/**
 * Counts providers matching the same filters as
 * listServiceProvidersService (pagination and sorting are ignored).
 */
export const countServiceProvidersService = async (
  filters: ListServiceProvidersFilters = {}
): Promise<number> => {
  const categoryIds = await resolveCategoryIds(filters);
  const conditions = buildProviderConditions(filters, categoryIds);

  const [result] = await db
    .select({ total: count() })
    .from(serviceProviders)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return Number(result?.total ?? 0);
};

/**
 * Counts services matching the same filters as listServicesService
 * (pagination and sorting are ignored).
 */
export const countServicesService = async (
  filters: ListServicesFilters = {}
): Promise<number> => {
  const categoryIds = await resolveCategoryIds(filters);
  const conditions = buildServiceConditions(filters, categoryIds);

  const [result] = await db
    .select({ total: count() })
    .from(services)
    .where(conditions.length > 0 ? and(...conditions) : undefined);

  return Number(result?.total ?? 0);
};

/**
 * Counts providers waiting for approval.
 */
export const countPendingServiceProvidersService =
  async (): Promise<number> => {
    return countServiceProvidersService({ status: "pending" });
  };

/**
 * Counts services waiting for approval.
 */
export const countPendingServicesService = async (): Promise<number> => {
  return countServicesService({ status: "pending" });
};

/* =========================================================
   DASHBOARD STATISTICS
   ========================================================= */

/**
 * Retrieves provider statistics for the admin dashboard.
 *
 * Useful for:
 * - Total providers
 * - Providers per status
 * - Verified providers
 * - Average rating of active providers (that have ratings)
 *
 * Optionally restricted to one campus.
 */
export const getServiceProviderStatsService = async (
  campusId?: string
): Promise<ServiceProviderStats> => {
  const baseConditions: SQL[] = [isNull(serviceProviders.deletedAt)];

  if (campusId) {
    baseConditions.push(eq(serviceProviders.campusId, campusId));
  }

  const [statusRows, verifiedResult, ratingResult] = await Promise.all([
    db
      .select({ status: serviceProviders.status, total: count() })
      .from(serviceProviders)
      .where(and(...baseConditions))
      .groupBy(serviceProviders.status),

    db
      .select({ total: count() })
      .from(serviceProviders)
      .where(
        and(
          ...baseConditions,
          eq(serviceProviders.status, "active"),
          eq(serviceProviders.isVerified, true)
        )
      ),

    db
      .select({
        average: sql<string>`COALESCE(AVG(${serviceProviders.ratingAvg}), 0)`,
      })
      .from(serviceProviders)
      .where(
        and(
          ...baseConditions,
          eq(serviceProviders.status, "active"),
          sql`${serviceProviders.ratingCount} > 0`
        )
      ),
  ]);

  const byStatus: Record<string, number> = {};

  serviceStatusEnum.enumValues.forEach((status) => {
    byStatus[status] = 0;
  });

  let total = 0;

  statusRows.forEach((row) => {
    const value = Number(row.total ?? 0);
    byStatus[row.status] = value;
    total += value;
  });

  return {
    total,
    byStatus,
    verified: Number(verifiedResult[0]?.total ?? 0),
    averageRating:
      Math.round(Number(ratingResult[0]?.average ?? 0) * 100) / 100,
  };
};

/**
 * Retrieves service statistics for the admin dashboard.
 *
 * Useful for:
 * - Total services
 * - Services per status
 * - Active services currently switched to unavailable
 * - Average starting price of active services
 *
 * Optionally restricted to one campus.
 */
export const getServiceStatsService = async (
  campusId?: string
): Promise<ServiceStats> => {
  const baseConditions: SQL[] = [ne(services.status, "removed")];

  if (campusId) {
    baseConditions.push(eq(services.campusId, campusId));
  }

  const [statusRows, unavailableResult, averageResult] = await Promise.all([
    db
      .select({ status: services.status, total: count() })
      .from(services)
      .where(and(...baseConditions))
      .groupBy(services.status),

    db
      .select({ total: count() })
      .from(services)
      .where(
        and(
          ...baseConditions,
          eq(services.status, "active"),
          eq(services.isActive, false)
        )
      ),

    db
      .select({
        average: sql<string>`COALESCE(AVG(${services.priceMinKes}), 0)`,
      })
      .from(services)
      .where(and(...baseConditions, eq(services.status, "active"))),
  ]);

  const byStatus: Record<string, number> = {};

  serviceStatusEnum.enumValues.forEach((status) => {
    byStatus[status] = 0;
  });

  let total = 0;

  statusRows.forEach((row) => {
    const value = Number(row.total ?? 0);
    byStatus[row.status] = value;
    total += value;
  });

  return {
    total,
    byStatus,
    unavailable: Number(unavailableResult[0]?.total ?? 0),
    averageMinPriceKes: Math.round(Number(averageResult[0]?.average ?? 0)),
  };
};

/**
 * Retrieves an owner's dashboard statistics.
 *
 * Useful for:
 * - Providers per status and total profile views
 * - Services per status across all of the owner's providers
 */
export const getOwnerServiceStatsService = async (
  ownerId: string
): Promise<OwnerServiceStats> => {
  const [providerRows, serviceRows] = await Promise.all([
    db
      .select({
        status: serviceProviders.status,
        total: count(),
        views: sql<string>`COALESCE(SUM(${serviceProviders.viewCount}), 0)`,
      })
      .from(serviceProviders)
      .where(
        and(
          eq(serviceProviders.ownerId, ownerId),
          isNull(serviceProviders.deletedAt)
        )
      )
      .groupBy(serviceProviders.status),

    db
      .select({ status: services.status, total: count() })
      .from(services)
      .innerJoin(serviceProviders, eq(services.providerId, serviceProviders.id))
      .where(
        and(
          eq(serviceProviders.ownerId, ownerId),
          isNull(serviceProviders.deletedAt),
          ne(services.status, "removed")
        )
      )
      .groupBy(services.status),
  ]);

  const providerByStatus: Record<string, number> = {};
  const serviceByStatus: Record<string, number> = {};

  serviceStatusEnum.enumValues.forEach((status) => {
    providerByStatus[status] = 0;
    serviceByStatus[status] = 0;
  });

  let providerTotal = 0;
  let totalViews = 0;

  providerRows.forEach((row) => {
    const value = Number(row.total ?? 0);
    providerByStatus[row.status] = value;
    providerTotal += value;
    totalViews += Number(row.views ?? 0);
  });

  let serviceTotal = 0;

  serviceRows.forEach((row) => {
    const value = Number(row.total ?? 0);
    serviceByStatus[row.status] = value;
    serviceTotal += value;
  });

  return {
    providers: {
      total: providerTotal,
      byStatus: providerByStatus,
      totalViews,
    },
    services: {
      total: serviceTotal,
      byStatus: serviceByStatus,
    },
  };
};

/**
 * Retrieves the lowest and highest price of public services.
 *
 * Useful for price filter sliders. Supports campus and
 * category (with children) filters. Unpriced services are ignored.
 */
export const getServicePriceRangeService = async (
  filters: Pick<
    ListServicesFilters,
    "campusId" | "categoryId" | "includeSubcategories"
  > = {}
): Promise<ServicePriceRange> => {
  const categoryIds = await resolveCategoryIds(filters);

  const conditions = buildServiceConditions(
    { campusId: filters.campusId, publicOnly: true },
    categoryIds
  );

  const [result] = await db
    .select({
      min: sql<string>`COALESCE(MIN(COALESCE(${services.priceMinKes}, ${services.priceMaxKes})), 0)`,
      max: sql<string>`COALESCE(MAX(COALESCE(${services.priceMaxKes}, ${services.priceMinKes})), 0)`,
    })
    .from(services)
    .where(and(...conditions));

  return {
    minPriceKes: Number(result?.min ?? 0),
    maxPriceKes: Number(result?.max ?? 0),
  };
};

/**
 * Counts public services per category.
 *
 * Services with `categoryId: null` are excluded so the UI does not
 * render an "Uncategorized (N)" chip.
 *
 * Useful for showing "Haircuts (24)" next to each category.
 */
export const getServiceCountsByCategoryService = async (
  campusId?: string
): Promise<ServiceCategoryCount[]> => {
  const conditions: SQL[] = [
    publicServiceVisibility(),
    isNotNull(services.categoryId),
  ];

  if (campusId) {
    conditions.push(eq(services.campusId, campusId));
  }

  const rows = await db
    .select({
      categoryId: services.categoryId,
      total: count(),
    })
    .from(services)
    .where(and(...conditions))
    .groupBy(services.categoryId);

  return rows.map((row) => ({
    categoryId: row.categoryId,
    total: Number(row.total ?? 0),
  }));
};