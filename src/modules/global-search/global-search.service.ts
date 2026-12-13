// src/modules/global-search/global-search.service.ts
import db from "../../drizzle/db";
import {
  services,
  serviceProviders,
  listings,
  hostels,
  projects,
  opportunities,
  events,
  brandDeals,
  businesses,
  users,
} from "../../drizzle/schema";

import {
  and,
  or,
  eq,
  ilike,
  ne,
  isNull,
  desc,
  sql,
  type SQL,
} from "drizzle-orm";

/* =========================================================
   TYPES
   ========================================================= */

export type GlobalSearchType =
  | "service"
  | "provider"
  | "listing"
  | "hostel"
  | "project"
  | "opportunity"
  | "event"
  | "brand_deal"
  | "business"
  | "user";

export interface GlobalSearchFilters {
  search: string;
  campusId?: string;
  types?: GlobalSearchType[];
  categoryId?: string;
  minPriceKes?: number;
  maxPriceKes?: number;
  verifiedOnly?: boolean;
  page?: number;
  limit?: number;
}

export interface GlobalSearchResult {
  id: string;
  type: GlobalSearchType;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  priceKes: number | null;
  priceUnit: string | null;
  rating: number | null;
  ratingCount: number;
  isVerified: boolean;
  campusId: string | null;
  createdAt: string;
  raw: Record<string, unknown>;
}

export interface GlobalSearchResponse {
  data: GlobalSearchResult[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  counts: Record<GlobalSearchType, number>;
}

/* =========================================================
   HELPERS
   ========================================================= */

const escapeLike = (value: string): string =>
  value.replace(/[\\%_]/g, "\\$&");

const pattern = (value: string): string =>
  `%${escapeLike(value.trim())}%`;

const normalizePagination = (page?: number, limit?: number) => {
  const safePage = Number.isFinite(page) && page ? Math.max(1, Math.floor(page)) : 1;
  const safeLimit = Number.isFinite(limit) && limit
    ? Math.min(50, Math.max(1, Math.floor(limit)))
    : 20;
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
};

/* =========================================================
   PER-TYPE SEARCH FUNCTIONS
   ========================================================= */

/**
 * ✅ Services — loads provider (with verification badge) and cover image
 */
const searchServices = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(services.status, "active"),
    eq(services.isActive, true),
    or(
      sql`${services.title} ILIKE ${p} ESCAPE '\\'`,
      sql`${services.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(services.campusId, filters.campusId));
  if (filters.categoryId) conditions.push(eq(services.categoryId, filters.categoryId));
  if (filters.minPriceKes !== undefined) {
    conditions.push(
      sql`COALESCE(${services.priceMaxKes}, ${services.priceMinKes}) >= ${filters.minPriceKes}` as SQL
    );
  }
  if (filters.maxPriceKes !== undefined) {
    conditions.push(
      sql`COALESCE(${services.priceMinKes}, ${services.priceMaxKes}) <= ${filters.maxPriceKes}` as SQL
    );
  }

  const rows = await db.query.services.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(services.createdAt)],
    with: {
      provider: {
        columns: {
          id: true,
          name: true,
          isVerified: true,
          logoUrl: true,
          ratingAvg: true,
          ratingCount: true,
        },
      },
      campus: { columns: { id: true, name: true } },
      images: {
        limit: 1,
        orderBy: [desc(services.isActive)],
      },
    },
  });

  return rows
    .filter((r) => !filters.verifiedOnly || r.provider?.isVerified)
    .map((r) => ({
      id: r.id,
      type: "service" as const,
      title: r.title,
      subtitle: r.provider?.name ?? null,
      imageUrl: r.images?.[0]?.url ?? null,
      priceKes: r.priceMinKes,
      priceUnit: r.pricingUnit,
      rating: Number(r.provider?.ratingAvg ?? 0),
      ratingCount: r.provider?.ratingCount ?? 0,
      isVerified: r.provider?.isVerified ?? false,
      campusId: r.campusId,
      createdAt: r.createdAt.toISOString(),
      raw: r as unknown as Record<string, unknown>,
    }));
};

/**
 * ✅ Providers — loads category relation
 */
const searchProviders = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(serviceProviders.status, "active"),
    isNull(serviceProviders.deletedAt),
    or(
      sql`${serviceProviders.name} ILIKE ${p} ESCAPE '\\'`,
      sql`${serviceProviders.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(serviceProviders.campusId, filters.campusId));

  const rows = await db.query.serviceProviders.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(serviceProviders.ratingAvg)],
    with: {
      campus: { columns: { id: true, name: true } },
      category: { columns: { id: true, name: true, slug: true } },
    },
  });

  return rows
    .filter((r) => !filters.verifiedOnly || r.isVerified)
    .map((r) => ({
      id: r.id,
      type: "provider" as const,
      title: r.name,
      subtitle: r.category?.name ?? "Service Provider",
      imageUrl: r.logoUrl,
      priceKes: null,
      priceUnit: null,
      rating: Number(r.ratingAvg ?? 0),
      ratingCount: r.ratingCount,
      isVerified: r.isVerified,
      campusId: r.campusId,
      createdAt: r.createdAt.toISOString(),
      raw: r as unknown as Record<string, unknown>,
    }));
};

/**
 * ✅ Listings — loads seller + campus + cover image
 */
const searchListings = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(listings.status, "active"),
    isNull(listings.deletedAt),
    or(
      sql`${listings.title} ILIKE ${p} ESCAPE '\\'`,
      sql`${listings.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(listings.campusId, filters.campusId));
  if (filters.minPriceKes !== undefined) {
    conditions.push(sql`${listings.priceKes} >= ${filters.minPriceKes}` as SQL);
  }
  if (filters.maxPriceKes !== undefined) {
    conditions.push(sql`${listings.priceKes} <= ${filters.maxPriceKes}` as SQL);
  }

  const rows = await db.query.listings.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(listings.createdAt)],
    with: {
      seller: {
        columns: { id: true, fullName: true, isPhoneVerified: true, role: true },
      },
      campus: { columns: { id: true, name: true } },
      images: {
        limit: 1,
        orderBy: [desc(listings.isBoosted)],
      },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    type: "listing" as const,
    title: r.title,
    subtitle: r.seller?.fullName ?? null,
    imageUrl: r.images?.[0]?.url ?? null,
    priceKes: r.priceKes,
    priceUnit: null,
    rating: null,
    ratingCount: 0,
    isVerified:
      (r.seller as any)?.role === "business" ||
      (r.seller as any)?.isVerified === true ||
      (r.seller?.isPhoneVerified ?? false),
    campusId: r.campusId,
    createdAt: r.createdAt.toISOString(),
    raw: r as unknown as Record<string, unknown>,
  }));
};

/**
 * ✅ Hostels — loads campus + cover image
 */
const searchHostels = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(hostels.status, "active"),
    isNull(hostels.deletedAt),
    or(
      sql`${hostels.name} ILIKE ${p} ESCAPE '\\'`,
      sql`${hostels.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(hostels.campusId, filters.campusId));

  const rows = await db.query.hostels.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(hostels.createdAt)],
    with: {
      campus: { columns: { id: true, name: true } },
      images: {
        limit: 1,
        orderBy: [desc(hostels.isFeatured)],
      },
    },
  });

  return rows
    .filter((r) => !filters.verifiedOnly || r.isVerified)
    .map((r) => ({
      id: r.id,
      type: "hostel" as const,
      title: r.name,
      subtitle: r.roomType,
      imageUrl: r.images?.[0]?.url ?? null,
      priceKes: r.pricePerMonthKes,
      priceUnit: "per month",
      rating: Number(r.ratingAvg ?? 0),
      ratingCount: r.ratingCount,
      isVerified: r.isVerified,
      campusId: r.campusId,
      createdAt: r.createdAt.toISOString(),
      raw: r as unknown as Record<string, unknown>,
    }));
};

/**
 * ✅ Projects — loads campus
 */
const searchProjects = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(projects.status, "active"),
    isNull(projects.deletedAt),
    or(
      sql`${projects.title} ILIKE ${p} ESCAPE '\\'`,
      sql`${projects.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(projects.campusId, filters.campusId));

  const rows = await db.query.projects.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(projects.createdAt)],
    with: {
      campus: { columns: { id: true, name: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    type: "project" as const,
    title: r.title,
    subtitle: r.category,
    imageUrl: r.coverUrl,
    priceKes: r.fundingGoalKes > 0 ? r.fundingGoalKes : null,
    priceUnit: "funding goal",
    rating: null,
    ratingCount: 0,
    isVerified: false,
    campusId: r.campusId,
    createdAt: r.createdAt.toISOString(),
    raw: r as unknown as Record<string, unknown>,
  }));
};

/**
 * ✅ Opportunities — loads campus
 */
const searchOpportunities = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(opportunities.status, "open"),
    or(
      sql`${opportunities.title} ILIKE ${p} ESCAPE '\\'`,
      sql`${opportunities.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(opportunities.campusId, filters.campusId));

  const rows = await db.query.opportunities.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(opportunities.createdAt)],
    with: {
      campus: { columns: { id: true, name: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    type: "opportunity" as const,
    title: r.title,
    subtitle: r.organization,
    imageUrl: null,
    priceKes: r.stipendKes,
    priceUnit: "stipend",
    rating: null,
    ratingCount: 0,
    isVerified: false,
    campusId: r.campusId,
    createdAt: r.createdAt.toISOString(),
    raw: r as unknown as Record<string, unknown>,
  }));
};

/**
 * ✅ Events — loads campus
 */
const searchEvents = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(events.status, "active"),
    or(
      sql`${events.title} ILIKE ${p} ESCAPE '\\'`,
      sql`${events.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(events.campusId, filters.campusId));

  const rows = await db.query.events.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(events.startsAt)],
    with: {
      campus: { columns: { id: true, name: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    type: "event" as const,
    title: r.title,
    subtitle: r.venue,
    imageUrl: r.posterUrl,
    priceKes: null,
    priceUnit: null,
    rating: null,
    ratingCount: 0,
    isVerified: r.isPromoted,
    campusId: r.campusId,
    createdAt: r.createdAt.toISOString(),
    raw: r as unknown as Record<string, unknown>,
  }));
};

/**
 * ✅ Brand Deals — loads brand + campus
 */
const searchBrandDeals = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(brandDeals.status, "active"),
    or(
      sql`${brandDeals.title} ILIKE ${p} ESCAPE '\\'`,
      sql`${brandDeals.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(brandDeals.campusId, filters.campusId));

  const rows = await db.query.brandDeals.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(brandDeals.createdAt)],
    with: {
      brand: {
        columns: { id: true, name: true, logoUrl: true, isVerified: true },
      },
      campus: { columns: { id: true, name: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    type: "brand_deal" as const,
    title: r.title,
    subtitle: r.brand?.name ?? null,
    imageUrl: r.brand?.logoUrl ?? null,
    priceKes: null,
    priceUnit: null,
    rating: null,
    ratingCount: 0,
    isVerified: r.brand?.isVerified ?? false,
    campusId: r.campusId,
    createdAt: r.createdAt.toISOString(),
    raw: r as unknown as Record<string, unknown>,
  }));
};

/**
 * ✅ Businesses — loads category + primary campus
 */
const searchBusinesses = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    eq(businesses.status, "active"),
    isNull(businesses.deletedAt),
    or(
      sql`${businesses.name} ILIKE ${p} ESCAPE '\\'`,
      sql`${businesses.description} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(businesses.primaryCampusId, filters.campusId));

  const rows = await db.query.businesses.findMany({
    where: and(...conditions),
    limit: 50,
    orderBy: [desc(businesses.createdAt)],
    with: {
      primaryCampus: { columns: { id: true, name: true } },
      category: { columns: { id: true, name: true, slug: true } },
    },
  });

  return rows
    .filter((r) => !filters.verifiedOnly || r.isVerified)
    .map((r) => ({
      id: r.id,
      type: "business" as const,
      title: r.name,
      subtitle: r.category?.name ?? null,
      imageUrl: r.logoUrl,
      priceKes: null,
      priceUnit: null,
      rating: Number(r.ratingAvg ?? 0),
      ratingCount: r.ratingCount,
      isVerified: r.isVerified,
      campusId: r.primaryCampusId,
      createdAt: r.createdAt.toISOString(),
      raw: r as unknown as Record<string, unknown>,
    }));
};

/**
 * ✅ Users — no relations needed
 */
const searchUsers = async (term: string, filters: GlobalSearchFilters) => {
  const p = pattern(term);
  const conditions: SQL[] = [
    isNull(users.deletedAt),
    eq(users.isActive, true),
    or(
      sql`${users.fullName} ILIKE ${p} ESCAPE '\\'`,
      sql`${users.email} ILIKE ${p} ESCAPE '\\'`
    ),
  ] as SQL[];

  if (filters.campusId) conditions.push(eq(users.campusId, filters.campusId));

  const rows = await db.query.users.findMany({
    where: and(...conditions),
    limit: 30,
    orderBy: [desc(users.createdAt)],
    columns: {
      id: true,
      fullName: true,
      avatarUrl: true,
      role: true,
      campusId: true,
      createdAt: true,
      isPhoneVerified: true,
    },
  });

  return rows.map((r) => ({
    id: r.id,
    type: "user" as const,
    title: r.fullName,
    subtitle: r.role,
    imageUrl: r.avatarUrl,
    priceKes: null,
    priceUnit: null,
    rating: null,
    ratingCount: 0,
    isVerified: r.isPhoneVerified,
    campusId: r.campusId,
    createdAt: r.createdAt.toISOString(),
    raw: r as unknown as Record<string, unknown>,
  }));
};

/* =========================================================
   MAIN SEARCH
   ========================================================= */

const SEARCHERS: Record<
  GlobalSearchType,
  (term: string, filters: GlobalSearchFilters) => Promise<GlobalSearchResult[]>
> = {
  service: searchServices,
  provider: searchProviders,
  listing: searchListings,
  hostel: searchHostels,
  project: searchProjects,
  opportunity: searchOpportunities,
  event: searchEvents,
  brand_deal: searchBrandDeals,
  business: searchBusinesses,
  user: searchUsers,
};

const ALL_TYPES: GlobalSearchType[] = [
  "service", "provider", "listing", "hostel", "project",
  "opportunity", "event", "brand_deal", "business", "user",
];

export const globalSearchService = async (
  filters: GlobalSearchFilters
): Promise<GlobalSearchResponse> => {
  if (!filters.search?.trim()) {
    throw new Error("A search term is required");
  }

  const { page, limit, offset } = normalizePagination(filters.page, filters.limit);
  const types = filters.types?.length ? filters.types : ALL_TYPES;

  // 1. Run all searches in parallel
  const resultsPerType = await Promise.all(
    types.map(async (type) => {
      try {
        const rows = await SEARCHERS[type](filters.search, filters);
        return { type, rows };
      } catch (error) {
        console.error(`Global search error for ${type}:`, error);
        return { type, rows: [] as GlobalSearchResult[] };
      }
    })
  );

  // 2. Compute counts per type
  const counts = {} as Record<GlobalSearchType, number>;
  ALL_TYPES.forEach((t) => {
    counts[t] = 0;
  });
  resultsPerType.forEach(({ type, rows }) => {
    counts[type] = rows.length;
  });

  // 3. Merge + sort (highest rating first, then newest)
  const merged = resultsPerType
    .flatMap((r) => r.rows)
    .sort((a, b) => {
      const ratingDiff = (b.rating ?? 0) - (a.rating ?? 0);
      if (Math.abs(ratingDiff) > 0.5) return ratingDiff;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const total = merged.length;
  const paginated = merged.slice(offset, offset + limit);

  return {
    data: paginated,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
    counts,
  };
};