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

export type ServiceStatus = TSelectService["status"];
export type ServiceProviderStatus = TSelectServiceProvider["status"];

export interface ServiceActor {
  id: string;
  role: TSelectUser["role"];
}

export type ServiceOwnerSummary = Pick<
  TSelectUser,
  | "id"
  | "fullName"
  | "avatarUrl"
  | "trustTier"
  | "isPhoneVerified"
  | "createdAt"
>;

export type ServiceCategorySummary = Pick<
  TSelectCategory,
  "id" | "name" | "slug" | "parentId"
>;

export type ServiceCampusSummary = Pick<
  TSelectCampus,
  "id" | "name" | "slug" | "county" | "town"
>;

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

export type ServiceProviderCard = TSelectServiceProvider & {
  category: ServiceCategorySummary | null;
  campus: ServiceCampusSummary;
};

export type ServiceProviderDetails = ServiceProviderCard & {
  owner: ServiceOwnerSummary;
  services: TSelectService[];
};

export type ServiceCard = TSelectService & {
  provider: ServiceProviderSummary;
  category: ServiceCategorySummary | null;
  images: TSelectServiceImage[];
};

export type ServiceDetails = TSelectService & {
  provider: ServiceProviderSummary;
  campus: ServiceCampusSummary;
  category: ServiceCategorySummary | null;
  images: TSelectServiceImage[];
};

export type ServiceProviderSortBy =
  | "createdAt"
  | "updatedAt"
  | "name"
  | "ratingAvg"
  | "ratingCount"
  | "viewCount"
  | "distance";

export type ServiceSortBy =
  | "createdAt"
  | "updatedAt"
  | "priceMinKes"
  | "title"
  | "providerRating";

export type ServiceSortOrder = "asc" | "desc";

export interface ListServiceProvidersFilters {
  search?: string;
  campusId?: string;
  categoryId?: string;
  includeSubcategories?: boolean;
  ownerId?: string;
  status?: ServiceProviderStatus | ServiceProviderStatus[];
  isVerified?: boolean;
  minRating?: number;
  nearLatitude?: number;
  nearLongitude?: number;
  radiusKm?: number;
  publicOnly?: boolean;
  includeDeleted?: boolean;
  verifiedFirst?: boolean;
  page?: number;
  limit?: number;
  sortBy?: ServiceProviderSortBy;
  sortOrder?: ServiceSortOrder;
}

export interface ListServicesFilters {
  search?: string;
  campusId?: string;
  categoryId?: string;
  includeSubcategories?: boolean;
  providerId?: string;
  ownerId?: string;
  status?: ServiceStatus | ServiceStatus[];
  isActive?: boolean;
  minPriceKes?: number;
  maxPriceKes?: number;
  includeUnpriced?: boolean;
  pricingUnit?: string;
  providerVerified?: boolean;
  minProviderRating?: number;
  createdAfter?: Date;
  excludeId?: string;
  publicOnly?: boolean;
  includeRemoved?: boolean;
  page?: number;
  limit?: number;
  sortBy?: ServiceSortBy;
  sortOrder?: ServiceSortOrder;
}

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

export interface ServiceImageInput {
  url: string;
  sortOrder?: number;
  isCover?: boolean;
}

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
    latitude?: number | null;
    longitude?: number | null;
    status?: "draft" | "pending";
  };

export interface CreateServiceProviderOptions {
  autoApprove?: boolean;
  actor: ServiceActor;
}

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
  requireReapproval?: boolean;
}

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
  autoApprove?: boolean;
  actor: ServiceActor;
}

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
  requireReapproval?: boolean;
}

export interface ChangeServiceStatusOptions {
  reason?: string;
  autoApprove?: boolean;
}

export interface ReorderServiceImageItem {
  id: string;
  sortOrder: number;
}

export interface ServiceProviderStats {
  total: number;
  byStatus: Record<string, number>;
  verified: number;
  averageRating: number;
}

export interface ServiceStats {
  total: number;
  byStatus: Record<string, number>;
  unavailable: number;
  averageMinPriceKes: number;
}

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

const MAX_SERVICE_IMAGES = 10;
const MAX_PRICE_KES = 100_000_000;
const MAX_PROVIDERS_PER_OWNER = 5;
const MAX_SERVICES_PER_PROVIDER = 50;
const OPEN_STATUSES: ServiceStatus[] = ["draft", "pending", "active"];

const OWNER_STATUS_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  draft: ["pending"],
  pending: ["draft"],
  active: ["draft"],
  suspended: [],
  removed: [],
};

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

const escapeLike = (value: string): string => {
  return value.replace(/[\\%_]/g, "\\$&");
};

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

const assertProviderOwnerOrAdmin = (
  provider: TSelectServiceProvider,
  actor: ServiceActor
): void => {
  if (provider.ownerId !== actor.id && !isAdminActor(actor)) {
    throw new Error("You do not have permission to modify this provider");
  }
};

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

const distanceKmSql = (latitude: number, longitude: number): SQL<number> => {
  return sql<number>`(6371 * acos(LEAST(1, GREATEST(-1,
    cos(radians(${latitude}::float8)) * cos(radians(${serviceProviders.latitude}::float8))
    * cos(radians(${serviceProviders.longitude}::float8) - radians(${longitude}::float8))
    + sin(radians(${latitude}::float8)) * sin(radians(${serviceProviders.latitude}::float8))
  ))))`;
};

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

const providerRatingSql = sql`(SELECT ${serviceProviders.ratingAvg} FROM ${serviceProviders} WHERE ${serviceProviders.id} = ${services.providerId})`;

/* ---------------------- Query builders: providers ---------------------- */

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

  // ✅ Added role to fetch
  const owner = await db.query.users.findFirst({
    where: and(eq(users.id, payload.ownerId), isNull(users.deletedAt)),
    columns: {
      id: true,
      campusId: true,
      phone: true,
      isActive: true,
      role: true, // 👈 Added role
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

  // ✅ Auto approve & auto verify if business
  const isBusiness = owner.role === "business";
  const status: ServiceProviderStatus =
    requestedStatus === "pending" && (options.autoApprove || isBusiness)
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
      isVerified: isBusiness ? true : false, // ✅ Auto verify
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

export const getServiceProvidersByCategoryService = async (
  categoryId: string,
  filters: Omit<
    ListServiceProvidersFilters,
    "categoryId" | "status" | "publicOnly" | "includeDeleted"
  > = {}
): Promise<PaginatedServiceProviders> => {
  return getPublicServiceProvidersService({ ...filters, categoryId });
};

export const getMyServiceProvidersService = async (
  ownerId: string,
  filters: Omit<ListServiceProvidersFilters, "ownerId" | "includeDeleted"> = {}
): Promise<PaginatedServiceProviders> => {
  return listServiceProvidersService({ ...filters, ownerId });
};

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

  // ✅ Ensure business users maintain verified status
  if (actor.role === "business" && !provider.isVerified) {
    changes.isVerified = true;
  }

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

  // ✅ Ensure business users do not lose verification on update
  if (ownerEdit && nameChanged && provider.isVerified && actor.role !== "business") {
    changes.isVerified = false;
  }

  if (
    options.requireReapproval &&
    ownerEdit &&
    provider.status === "active" &&
    contentChanged &&
    actor.role !== "business" // ✅ Businesses skip re-approval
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

export const getPublicServiceDetailsByIdService = async (
  id: string
): Promise<ServiceDetails | undefined> => {
  return findServiceDetails(and(eq(services.id, id), publicServiceVisibility()));
};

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

export const getServicesByCategoryService = async (
  categoryId: string,
  filters: Omit<
    ListServicesFilters,
    "categoryId" | "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  return getPublicServicesService({ ...filters, categoryId });
};

export const getServicesByProviderService = async (
  providerId: string,
  filters: Omit<
    ListServicesFilters,
    "providerId" | "status" | "publicOnly" | "includeRemoved" | "isActive"
  > = {}
): Promise<PaginatedServices> => {
  return getPublicServicesService({ ...filters, providerId });
};

export const getMyServicesService = async (
  ownerId: string,
  filters: Omit<ListServicesFilters, "ownerId" | "includeRemoved"> = {}
): Promise<PaginatedServices> => {
  return listServicesService({ ...filters, ownerId });
};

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

export const getServiceImagesService = async (
  serviceId: string
): Promise<TSelectServiceImage[]> => {
  return db
    .select()
    .from(serviceImages)
    .where(eq(serviceImages.serviceId, serviceId))
    .orderBy(desc(serviceImages.isCover), asc(serviceImages.sortOrder));
};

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

export const serviceProviderExistsService = async (
  id: string
): Promise<boolean> => {
  const provider = await db.query.serviceProviders.findFirst({
    where: and(eq(serviceProviders.id, id), isNull(serviceProviders.deletedAt)),
    columns: { id: true },
  });

  return Boolean(provider);
};

export const serviceExistsService = async (id: string): Promise<boolean> => {
  const service = await db.query.services.findFirst({
    where: and(eq(services.id, id), ne(services.status, "removed")),
    columns: { id: true },
  });

  return Boolean(service);
};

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

export const countPendingServiceProvidersService =
  async (): Promise<number> => {
    return countServiceProvidersService({ status: "pending" });
  };

export const countPendingServicesService = async (): Promise<number> => {
  return countServicesService({ status: "pending" });
};

/* =========================================================
   DASHBOARD STATISTICS
   ========================================================= */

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