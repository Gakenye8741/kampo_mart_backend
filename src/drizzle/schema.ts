import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  numeric,
  jsonb,
  primaryKey,
  uniqueIndex,
  index,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

/* =========================================================
   1. ENUMS (grouped by domain)
   ========================================================= */

/* ---------- 1.1 Users, roles & trust ---------- */
export const userRoleEnum = pgEnum("user_role", ["student", "business", "landlord", "brand", "admin", "ambassador"]);
export const trustTierEnum = pgEnum("trust_tier", ["new_member", "member", "trusted_trader", "campus_legend"]);

/* ---------- 1.2 Categories & content types ---------- */
export const categoryTypeEnum = pgEnum("category_type", ["marketplace", "service", "hostel", "lost_found", "project", "opportunity", "deal", "event", "business"]);
export const savedItemTypeEnum = pgEnum("saved_item_type", ["listing", "service", "hostel", "project", "event", "brand_deal"]);
export const mediaTypeEnum = pgEnum("media_type", ["image", "video"]);

export const suggestionStatusEnum = pgEnum("suggestion_status", [
  "pending",
  "approved",
  "rejected",
]);

/* ---------- 1.3 Marketplace & trading ---------- */
export const listingStatusEnum = pgEnum("listing_status", ["draft", "pending", "active", "reserved", "sold", "expired", "removed"]);
export const listingConditionEnum = pgEnum("listing_condition", ["new", "like_new", "good", "fair", "poor"]);
export const offerStatusEnum = pgEnum("offer_status", ["pending", "countered", "accepted", "rejected", "withdrawn", "expired"]);
export const tradeStatusEnum = pgEnum("trade_status", ["pending", "reserved", "completed", "cancelled", "disputed"]);

/* ---------- 1.4 Services ---------- */
export const serviceStatusEnum = pgEnum("service_status", ["draft", "pending", "active", "suspended", "removed"]);

/* ---------- 1.5 Hostels ---------- */
export const hostelStatusEnum = pgEnum("hostel_status", ["draft", "pending", "active", "filled", "removed"]);

/* ---------- 1.6 Lost & found ---------- */
export const lostFoundTypeEnum = pgEnum("lost_found_type", ["lost", "found"]);
export const lostFoundStatusEnum = pgEnum("lost_found_status", ["open", "resolved", "expired", "removed"]);

/* ---------- 1.7 Innovation hub (projects) ---------- */
export const projectStatusEnum = pgEnum("project_status", ["draft", "pending", "active", "funded", "archived"]);
export const sponsorInterestStatusEnum = pgEnum("sponsor_interest_status", ["pending", "contacted", "committed", "declined"]);

/* ---------- 1.8 Brands & deals ---------- */
export const brandStatusEnum = pgEnum("brand_status", ["pending", "active", "suspended"]);
export const brandDealStatusEnum = pgEnum("brand_deal_status", ["draft", "pending", "active", "expired", "removed"]);
export const claimStatusEnum = pgEnum("claim_status", ["claimed", "redeemed", "expired"]);

/* ---------- 1.9 Events ---------- */
export const eventStatusEnum = pgEnum("event_status", ["draft", "pending", "active", "cancelled", "completed"]);

/* ---------- 1.10 Reviews ---------- */
export const reviewStatusEnum = pgEnum("review_status", ["published", "hidden", "removed"]);

/* ---------- 1.11 Verification ---------- */
export const verificationTypeEnum = pgEnum("verification_type", ["student", "seller", "business", "landlord", "brand"]);
export const verificationStatusEnum = pgEnum("verification_status", ["pending", "approved", "rejected", "expired"]);

/* ---------- 1.12 Reports & moderation ---------- */
export const reportTargetTypeEnum = pgEnum("report_target_type", ["user", "listing", "service", "hostel", "review", "message", "project", "brand_deal", "event"]);
export const reportStatusEnum = pgEnum("report_status", ["open", "reviewing", "resolved", "dismissed"]);
export const moderationActionTypeEnum = pgEnum("moderation_action_type", ["warn", "remove_listing", "suspend_user", "ban_user", "verify", "reject_verification", "dismiss_report"]);

/* ---------- 1.13 Karma & loyalty ---------- */
export const karmaEventTypeEnum = pgEnum("karma_event_type", ["trade_completed", "review_received", "listing_reported", "report_upheld", "verification_approved", "referral", "moderation_penalty", "manual_adjustment"]);
export const loyaltyEventTypeEnum = pgEnum("loyalty_event_type", ["earn", "redeem", "expire", "adjustment"]);
export const redemptionStatusEnum = pgEnum("redemption_status", ["pending", "fulfilled", "cancelled"]);

/* ---------- 1.14 Subscriptions & plans ---------- */
export const planTypeEnum = pgEnum("plan_type", ["business", "landlord", "brand", "advertiser"]);
export const billingIntervalEnum = pgEnum("billing_interval", ["weekly", "monthly", "semester", "yearly"]);
export const subscriptionStatusEnum = pgEnum("subscription_status", ["trialing", "active", "past_due", "cancelled", "expired"]);

/* ---------- 1.15 Payments ---------- */
export const paymentPurposeEnum = pgEnum("payment_purpose", ["subscription", "verification", "boost", "advertisement", "broadcast", "challenge", "escrow", "delivery", "reward", "business_campaign", "other"]);
export const paymentMethodEnum = pgEnum("payment_method", ["mpesa", "card", "bank", "cash", "manual"]);
export const paymentStatusEnum = pgEnum("payment_status", ["pending", "processing", "succeeded", "failed", "refunded", "held"]);

/* ---------- 1.16 Boosts & advertisements ---------- */
export const boostTargetTypeEnum = pgEnum("boost_target_type", ["listing", "service", "hostel", "project", "event", "brand_deal"]);
export const boostStatusEnum = pgEnum("boost_status", ["pending", "active", "expired", "cancelled"]);
export const adPlacementEnum = pgEnum("ad_placement", ["home_banner", "category_top", "sidebar"]);
export const adStatusEnum = pgEnum("ad_status", ["draft", "pending", "active", "paused", "expired"]);
export const adScopeEnum = pgEnum("ad_scope", [
  "campus",        // one campus
  "multi_campus",  // several campuses
  "national",      // every campus
]);

/* ---------- 1.17 Broadcasts & sponsored challenges ---------- */
export const broadcastStatusEnum = pgEnum("broadcast_status", ["draft", "scheduled", "sending", "sent", "failed"]);
export const challengeStatusEnum = pgEnum("challenge_status", ["draft", "open", "judging", "closed", "cancelled"]);
export const entryStatusEnum = pgEnum("entry_status", ["submitted", "shortlisted", "winner", "rejected"]);

/* ---------- 1.18 Escrow & disputes ---------- */
export const escrowStatusEnum = pgEnum("escrow_status", ["pending", "funded", "released", "refunded", "disputed", "cancelled"]);
export const disputeStatusEnum = pgEnum("dispute_status", ["open", "investigating", "resolved_buyer", "resolved_seller", "resolved_split", "closed"]);

/* ---------- 1.19 Chat & notifications ---------- */
export const conversationTypeEnum = pgEnum("conversation_type", ["direct", "trade", "support"]);
export const messageTypeEnum = pgEnum("message_type", ["text", "image", "file", "offer", "system"]);
export const notificationTypeEnum = pgEnum("notification_type", ["listing", "offer", "message", "review", "verification", "payment", "boost", "broadcast", "challenge", "system"]);

/* ---------- 1.20 Giveaways ---------- */
export const giveawayStatusEnum = pgEnum("giveaway_status", ["draft", "active", "closed", "drawn", "cancelled"]);

/* ---------- 1.21 Gigs & internships ---------- */
export const opportunityTypeEnum = pgEnum("opportunity_type", ["gig", "internship", "part_time", "volunteer"]);
export const opportunityStatusEnum = pgEnum("opportunity_status", ["open", "closed", "filled"]);
export const applicationStatusEnum = pgEnum("application_status", ["submitted", "reviewing", "shortlisted", "accepted", "rejected", "withdrawn"]);

/* ---------- 1.22 Delivery ---------- */
export const deliveryStatusEnum = pgEnum("delivery_status", ["requested", "accepted", "picked_up", "in_transit", "delivered", "failed", "cancelled"]);

/* ---------- 1.23 Businesses & paid promotions ---------- */
export const businessStatusEnum = pgEnum("business_status", ["pending", "active", "suspended", "removed"]);
export const businessScopeEnum = pgEnum("business_scope", ["campus", "countrywide"]);          // ← NEW
export const campaignTargetScopeEnum = pgEnum("campaign_target_scope", ["campus_specific", "nationwide"]);
export const campaignPlacementEnum = pgEnum("campaign_placement", ["home_banner", "category_top", "product_spotlight", "search_boost"]);
export const campaignStatusEnum = pgEnum("campaign_status", ["draft", "pending_payment", "active", "paused", "expired", "cancelled"]);

/* =========================================================
   2. CORE TABLES
   ========================================================= */

export const campuses = pgTable(
  "campuses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    county: varchar("county", { length: 120 }),
    town: varchar("town", { length: 120 }),
    address: text("address"),
    logoUrl: text("logo_url"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("campuses_county_idx").on(table.county)]
);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campusId: uuid("campus_id").references(() => campuses.id, { onDelete: "set null" }),
    role: userRoleEnum("role").default("student").notNull(),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull().unique(),
    email: varchar("email", { length: 255 }).unique(),
    passwordHash: text("password_hash"),
    avatarUrl: text("avatar_url"),
    bio: text("bio"),
    isPhoneVerified: boolean("is_phone_verified").default(false).notNull(),
    isEmailVerified: boolean("is_email_verified").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    trustTier: trustTierEnum("trust_tier").default("new_member").notNull(),
    karmaPoints: integer("karma_points").default(0).notNull(),
    loyaltyPoints: integer("loyalty_points").default(0).notNull(),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }).default("0").notNull(),
    ratingCount: integer("rating_count").default(0).notNull(),
    referralCode: varchar("referral_code", { length: 40 }).unique(),
    referredById: uuid("referred_by_id").references((): AnyPgColumn => users.id, {
      onDelete: "set null",
    }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("users_campus_idx").on(table.campusId),
    index("users_role_idx").on(table.role),
    index("users_trust_tier_idx").on(table.trustTier),
  ]
);

export const otpCodes = pgTable(
  "otp_codes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
   phone: varchar("phone", { length: 255 }).notNull(),
    codeHash: text("code_hash").notNull(),
    purpose: varchar("purpose", { length: 60 }).default("login").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("otp_codes_phone_idx").on(table.phone)]
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    ip: varchar("ip", { length: 60 }),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("sessions_user_idx").on(table.userId)]
);

export const deviceTokens = pgTable(
  "device_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    platform: varchar("platform", { length: 40 }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("device_tokens_user_idx").on(table.userId)]
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    type: categoryTypeEnum("type").notNull(),
    parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, {
      onDelete: "set null",
    }),
    iconUrl: text("icon_url"),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),

    // =========================================================
    // SUGGESTION WORKFLOW (NEW)
    // =========================================================
    /**
     * Where this category came from:
     * - "approved" -> created directly by admin OR a suggestion that was approved
     * - "pending"  -> suggested by a business person, awaiting admin review
     * - "rejected" -> suggestion was declined (kept for audit trail)
     *
     * Default is "approved" so existing rows + admin-created
     * categories are treated as normal, live categories.
     */
    suggestionStatus: suggestionStatusEnum("suggestion_status")
      .default("approved")
      .notNull(),

    /**
     * User who suggested this category (null for admin-created
     * categories). Uses SET NULL so deleting a user does not
     * wipe out the taxonomy.
     */
    suggestedBy: uuid("suggested_by").references(() => users.id, {
      onDelete: "set null",
    }),

    /**
     * Why the business person needed this category.
     * Cleared when approved; used as the rejection reason
     * when rejected (or replaced by admin's reason).
     */
    suggestionNote: text("suggestion_note"),

    /**
     * Optional: when the suggestion was reviewed.
     * Useful for the admin queue / audit dashboards.
     */
    suggestionReviewedAt: timestamp("suggestion_reviewed_at", {
      withTimezone: true,
    }),

    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("categories_type_idx").on(table.type),
    // NEW — fast admin queue lookups
    index("categories_suggestion_status_idx").on(table.suggestionStatus),
    // NEW — a given user's suggestions
    index("categories_suggested_by_idx").on(table.suggestedBy),
  ]
);

/* =========================================================
   3. MARKETPLACE
   ========================================================= */

export const listings = pgTable(
  "listings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    priceKes: integer("price_kes").notNull(),
    isNegotiable: boolean("is_negotiable").default(true).notNull(),
    condition: listingConditionEnum("condition"),
    status: listingStatusEnum("status").default("pending").notNull(),
    isBoosted: boolean("is_boosted").default(false).notNull(),
    boostExpiresAt: timestamp("boost_expires_at", { withTimezone: true }),
    viewCount: integer("view_count").default(0).notNull(),
    favoriteCount: integer("favorite_count").default(0).notNull(),
    location: varchar("location", { length: 255 }),
    contactPhone: varchar("contact_phone", { length: 20 }),
    contactWhatsapp: varchar("contact_whatsapp", { length: 20 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    soldAt: timestamp("sold_at", { withTimezone: true }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("listings_seller_idx").on(table.sellerId),
    index("listings_campus_status_idx").on(table.campusId, table.status),
    index("listings_category_idx").on(table.categoryId),
    index("listings_created_idx").on(table.createdAt),
  ]
);

export const listingImages = pgTable(
  "listing_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isCover: boolean("is_cover").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("listing_images_listing_idx").on(table.listingId)]
);

export const savedItems = pgTable(
  "saved_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    itemType: savedItemTypeEnum("item_type").notNull(),
    itemId: uuid("item_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("saved_items_user_item_uq").on(table.userId, table.itemType, table.itemId),
    index("saved_items_user_idx").on(table.userId),
  ]
);

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    parentOfferId: uuid("parent_offer_id").references((): AnyPgColumn => offers.id, {
      onDelete: "set null",
    }),
    amountKes: integer("amount_kes").notNull(),
    message: text("message"),
    status: offerStatusEnum("status").default("pending").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("offers_listing_idx").on(table.listingId),
    index("offers_buyer_idx").on(table.buyerId),
    index("offers_seller_idx").on(table.sellerId),
  ]
);

export const tradeDeals = pgTable(
  "trade_deals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id").references(() => offers.id, { onDelete: "set null" }),
    agreedPriceKes: integer("agreed_price_kes").notNull(),
    status: tradeStatusEnum("status").default("pending").notNull(),
    buyerConfirmedAt: timestamp("buyer_confirmed_at", { withTimezone: true }),
    sellerConfirmedAt: timestamp("seller_confirmed_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("trade_deals_listing_idx").on(table.listingId),
    index("trade_deals_buyer_idx").on(table.buyerId),
    index("trade_deals_seller_idx").on(table.sellerId),
  ]
);

/* =========================================================
   4. SERVICES
   ========================================================= */

export const serviceProviders = pgTable(
  "service_providers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    description: text("description"),
    phone: varchar("phone", { length: 20 }),
    whatsapp: varchar("whatsapp", { length: 20 }),
    email: varchar("email", { length: 255 }),
    logoUrl: text("logo_url"),
    coverUrl: text("cover_url"),
    address: text("address"),
    latitude: numeric("latitude", { precision: 10, scale: 7 }),
    longitude: numeric("longitude", { precision: 10, scale: 7 }),
    isVerified: boolean("is_verified").default(false).notNull(),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }).default("0").notNull(),
    ratingCount: integer("rating_count").default(0).notNull(),
    status: serviceStatusEnum("status").default("pending").notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("service_providers_owner_idx").on(table.ownerId),
    index("service_providers_campus_idx").on(table.campusId),
    index("service_providers_category_idx").on(table.categoryId),
  ]
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    providerId: uuid("provider_id")
      .notNull()
      .references(() => serviceProviders.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    priceMinKes: integer("price_min_kes"),
    priceMaxKes: integer("price_max_kes"),
    pricingUnit: varchar("pricing_unit", { length: 60 }),
    isActive: boolean("is_active").default(true).notNull(),
    status: serviceStatusEnum("status").default("pending").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("services_provider_idx").on(table.providerId),
    index("services_campus_idx").on(table.campusId),
  ]
);

export const serviceImages = pgTable(
  "service_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => services.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isCover: boolean("is_cover").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("service_images_service_idx").on(table.serviceId)]
);

/* =========================================================
   5. HOSTELS
   ========================================================= */

export const amenities = pgTable("amenities", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 120 }).notNull().unique(),
  icon: varchar("icon", { length: 80 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const hostels = pgTable(
  "hostels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    description: text("description"),
    address: text("address"),
    latitude: numeric("latitude", { precision: 10, scale: 7 }),
    longitude: numeric("longitude", { precision: 10, scale: 7 }),
    pricePerMonthKes: integer("price_per_month_kes").notNull(),
    pricePerSemesterKes: integer("price_per_semester_kes"),
    roomType: varchar("room_type", { length: 120 }),
    capacity: integer("capacity"),
    availableUnits: integer("available_units").default(0).notNull(),
    isVerified: boolean("is_verified").default(false).notNull(),
    isFeatured: boolean("is_featured").default(false).notNull(),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }).default("0").notNull(),
    ratingCount: integer("rating_count").default(0).notNull(),
    status: hostelStatusEnum("status").default("pending").notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("hostels_owner_idx").on(table.ownerId),
    index("hostels_campus_status_idx").on(table.campusId, table.status),
  ]
);

export const hostelImages = pgTable(
  "hostel_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    hostelId: uuid("hostel_id")
      .notNull()
      .references(() => hostels.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isCover: boolean("is_cover").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("hostel_images_hostel_idx").on(table.hostelId)]
);

export const hostelAmenities = pgTable(
  "hostel_amenities",
  {
    hostelId: uuid("hostel_id")
      .notNull()
      .references(() => hostels.id, { onDelete: "cascade" }),
    amenityId: uuid("amenity_id")
      .notNull()
      .references(() => amenities.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.hostelId, table.amenityId] })]
);

/* =========================================================
   6. LOST & FOUND
   ========================================================= */

export const lostFoundPosts = pgTable(
  "lost_found_posts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    type: lostFoundTypeEnum("type").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    category: varchar("category", { length: 120 }),
    location: varchar("location", { length: 255 }),
    occurredAt: timestamp("occurred_at", { withTimezone: true }),
    imageUrl: text("image_url"),
    contactPhone: varchar("contact_phone", { length: 20 }),
    status: lostFoundStatusEnum("status").default("open").notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("lost_found_campus_status_idx").on(table.campusId, table.status),
    index("lost_found_user_idx").on(table.userId),
  ]
);

/* =========================================================
   7. INNOVATION HUB
   ========================================================= */

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studentId: uuid("student_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    summary: text("summary"),
    description: text("description").notNull(),
    category: varchar("category", { length: 120 }),
    coverUrl: text("cover_url"),
    fundingGoalKes: integer("funding_goal_kes").default(0).notNull(),
    fundsRaisedKes: integer("funds_raised_kes").default(0).notNull(),
    status: projectStatusEnum("status").default("pending").notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("projects_student_idx").on(table.studentId),
    index("projects_campus_status_idx").on(table.campusId, table.status),
  ]
);

export const projectMedia = pgTable(
  "project_media",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    mediaType: mediaTypeEnum("media_type").default("image").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("project_media_project_idx").on(table.projectId)]
);

export const sponsorInterests = pgTable(
  "sponsor_interests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    sponsorUserId: uuid("sponsor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    message: text("message"),
    amountKes: integer("amount_kes"),
    status: sponsorInterestStatusEnum("status").default("pending").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("sponsor_interests_project_idx").on(table.projectId),
    check(
      "sponsor_interests_one_sponsor",
      sql`num_nonnulls(sponsor_user_id, brand_id) = 1`
    ),
  ]
);

/* =========================================================
   8. BRANDS & DEALS
   ========================================================= */

export const brands = pgTable(
  "brands",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    logoUrl: text("logo_url"),
    coverUrl: text("cover_url"),
    description: text("description"),
    website: varchar("website", { length: 255 }),
    phone: varchar("phone", { length: 20 }),
    email: varchar("email", { length: 255 }),
    isVerified: boolean("is_verified").default(false).notNull(),
    status: brandStatusEnum("status").default("pending").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("brands_owner_idx").on(table.ownerId)]
);

export const brandDeals = pgTable(
  "brand_deals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id").references(() => campuses.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    discountText: varchar("discount_text", { length: 255 }),
    promoCode: varchar("promo_code", { length: 80 }),
    terms: text("terms"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: brandDealStatusEnum("status").default("pending").notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    claimCount: integer("claim_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("brand_deals_brand_idx").on(table.brandId),
    index("brand_deals_campus_status_idx").on(table.campusId, table.status),
  ]
);

export const dealClaims = pgTable(
  "deal_claims",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    dealId: uuid("deal_id")
      .notNull()
      .references(() => brandDeals.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: varchar("code", { length: 80 }),
    status: claimStatusEnum("status").default("claimed").notNull(),
    claimedAt: timestamp("claimed_at", { withTimezone: true }).defaultNow().notNull(),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("deal_claims_deal_user_uq").on(table.dealId, table.userId),
    index("deal_claims_user_idx").on(table.userId),
  ]
);

/* =========================================================
   9. EVENTS
   ========================================================= */

export const events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizerId: uuid("organizer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    posterUrl: text("poster_url"),
    venue: varchar("venue", { length: 255 }),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    ticketUrl: text("ticket_url"),
    isPromoted: boolean("is_promoted").default(false).notNull(),
    status: eventStatusEnum("status").default("pending").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("events_organizer_idx").on(table.organizerId),
    index("events_campus_status_idx").on(table.campusId, table.status),
  ]
);

/* =========================================================
   10. REVIEWS
   ========================================================= */

export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    revieweeId: uuid("reviewee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    listingId: uuid("listing_id").references(() => listings.id, {
      onDelete: "cascade",
    }),
    serviceId: uuid("service_id").references(() => services.id, {
      onDelete: "cascade",
    }),
    hostelId: uuid("hostel_id").references(() => hostels.id, {
      onDelete: "cascade",
    }),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "cascade" }),
    businessId: uuid("business_id").references(() => businesses.id, {
      onDelete: "cascade",
    }),
    productId: uuid("product_id").references(() => businessProducts.id, {
      onDelete: "cascade",
    }),
    rating: integer("rating").notNull(),
    title: varchar("title", { length: 255 }),
    body: text("body"),
    isVerifiedPurchase: boolean("is_verified_purchase").default(false).notNull(),
    status: reviewStatusEnum("status").default("published").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("reviews_reviewee_idx").on(table.revieweeId),
    index("reviews_listing_idx").on(table.listingId),
    index("reviews_service_idx").on(table.serviceId),
    index("reviews_hostel_idx").on(table.hostelId),
    index("reviews_brand_idx").on(table.brandId),
    index("reviews_business_idx").on(table.businessId),
    index("reviews_product_idx").on(table.productId),
    uniqueIndex("reviews_reviewer_listing_uq").on(table.reviewerId, table.listingId),
    uniqueIndex("reviews_reviewer_service_uq").on(table.reviewerId, table.serviceId),
    uniqueIndex("reviews_reviewer_hostel_uq").on(table.reviewerId, table.hostelId),
    uniqueIndex("reviews_reviewer_brand_uq").on(table.reviewerId, table.brandId),
    uniqueIndex("reviews_reviewer_business_uq").on(table.reviewerId, table.businessId),
    uniqueIndex("reviews_reviewer_product_uq").on(table.reviewerId, table.productId),
    check("reviews_rating_range", sql`rating >= 1 AND rating <= 5`),
    check(
      "reviews_one_target",
      sql`num_nonnulls(listing_id, service_id, hostel_id, brand_id, business_id, product_id) <= 1`
    ),
  ]
);

export const reviewReplies = pgTable(
  "review_replies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reviewId: uuid("review_id")
      .notNull()
      .references(() => reviews.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("review_replies_review_idx").on(table.reviewId)]
);

/* =========================================================
   11. VERIFICATION & TRUST
   ========================================================= */

export const verifications = pgTable(
  "verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: verificationTypeEnum("type").notNull(),
    status: verificationStatusEnum("status").default("pending").notNull(),
    businessName: varchar("business_name", { length: 255 }),
    businessId: uuid("business_id").references(() => businesses.id, {
  onDelete: "cascade",
}),
    idNumber: varchar("id_number", { length: 80 }),
    reviewedById: uuid("reviewed_by_id").references(() => users.id, {
      onDelete: "set null",
    }),

    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("verifications_user_idx").on(table.userId),
    index("verifications_status_idx").on(table.status),
    index("verifications_business_idx").on(table.businessId),
  ]
);

export const verificationDocuments = pgTable(
  "verification_documents",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    verificationId: uuid("verification_id")
      .notNull()
      .references(() => verifications.id, { onDelete: "cascade" }),
    documentType: varchar("document_type", { length: 80 }).notNull(),
    fileUrl: text("file_url").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("verification_docs_verification_idx").on(table.verificationId)]
);

/* =========================================================
   12. REPORTS & MODERATION
   ========================================================= */

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: reportTargetTypeEnum("target_type").notNull(),
    targetUserId: uuid("target_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    listingId: uuid("listing_id").references(() => listings.id, {
      onDelete: "cascade",
    }),
    serviceId: uuid("service_id").references(() => services.id, {
      onDelete: "cascade",
    }),
    hostelId: uuid("hostel_id").references(() => hostels.id, {
      onDelete: "cascade",
    }),
    reviewId: uuid("review_id").references(() => reviews.id, { onDelete: "cascade" }),
    messageId: uuid("message_id").references(() => messages.id, {
      onDelete: "cascade",
    }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    brandDealId: uuid("brand_deal_id").references(() => brandDeals.id, {
      onDelete: "cascade",
    }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 255 }).notNull(),
    description: text("description"),
    status: reportStatusEnum("status").default("open").notNull(),
    reviewedById: uuid("reviewed_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    resolutionNotes: text("resolution_notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("reports_status_idx").on(table.status),
    index("reports_reporter_idx").on(table.reporterId),
    check(
      "reports_one_target",
      sql`num_nonnulls(target_user_id, listing_id, service_id, hostel_id, review_id, message_id, project_id, brand_deal_id, event_id) = 1`
    ),
  ]
);

export const moderationActions = pgTable(
  "moderation_actions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reportId: uuid("report_id").references(() => reports.id, { onDelete: "set null" }),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actionType: moderationActionTypeEnum("action_type").notNull(),
    targetUserId: uuid("target_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    targetListingId: uuid("target_listing_id").references(() => listings.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("moderation_actions_report_idx").on(table.reportId)]
);

export const karmaEvents = pgTable(
  "karma_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    eventType: karmaEventTypeEnum("event_type").notNull(),
    referenceType: varchar("reference_type", { length: 60 }),
    referenceId: uuid("reference_id"),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("karma_events_user_idx").on(table.userId)]
);

/* =========================================================
   13. SUBSCRIPTIONS & MONETIZATION
   ========================================================= */

export const subscriptionPlans = pgTable("subscription_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 60 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  planType: planTypeEnum("plan_type").notNull(),
  billingInterval: billingIntervalEnum("billing_interval").notNull(),
  priceKes: integer("price_kes").notNull(),
  trialDays: integer("trial_days").default(0).notNull(),
  features: jsonb("features").$type<Record<string, unknown>>(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id, { onDelete: "restrict" }),
    status: subscriptionStatusEnum("status").default("trialing").notNull(),
    currentPeriodStart: timestamp("current_period_start", { withTimezone: true }),
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    trialEndsAt: timestamp("trial_ends_at", { withTimezone: true }),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("subscriptions_user_idx").on(table.userId),
    index("subscriptions_status_idx").on(table.status),
  ]
);

export const boosts = pgTable(
  "boosts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: boostTargetTypeEnum("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    status: boostStatusEnum("status").default("pending").notNull(),
    amountKes: integer("amount_kes").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("boosts_target_idx").on(table.targetType, table.targetId)]
);

export const advertisements = pgTable(
  "advertisements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    advertiserId: uuid("advertiser_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    // one-campus ads use this; national / multi-campus ads leave it null
    campusId: uuid("campus_id").references(() => campuses.id, {
      onDelete: "set null",
    }),

    // NEW
    scope: adScopeEnum("scope").default("campus").notNull(),
    // NEW — used when scope = "multi_campus"
    campusIds: uuid("campus_ids")
      .array()
      .default(sql`'{}'::uuid[]`)
      .notNull(),

    title: varchar("title", { length: 255 }).notNull(),
    imageUrl: text("image_url").notNull(),
    targetUrl: text("target_url"),
    placement: adPlacementEnum("placement").default("home_banner").notNull(),
    status: adStatusEnum("status").default("pending").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    amountKes: integer("amount_kes").notNull(),
    impressions: integer("impressions").default(0).notNull(),
    clicks: integer("clicks").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("advertisements_campus_status_idx").on(table.campusId, table.status),
    // NEW
    index("advertisements_scope_status_idx").on(table.scope, table.status),
    index("advertisements_campus_ids_gin_idx").using("gin", table.campusIds),
    check(
      "advertisements_multi_campus_check",
      sql`${table.scope} <> 'multi_campus' OR cardinality(${table.campusIds}) >= 2`
    ),
  ]
);

export const campusBroadcasts = pgTable(
  "campus_broadcasts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body").notNull(),
    status: broadcastStatusEnum("status").default("draft").notNull(),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    recipientCount: integer("recipient_count").default(0).notNull(),
    amountKes: integer("amount_kes").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("campus_broadcasts_campus_idx").on(table.campusId)]
);

export const sponsoredChallenges = pgTable(
  "sponsored_challenges",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    campusId: uuid("campus_id").references(() => campuses.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    prizeDescription: text("prize_description"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: challengeStatusEnum("status").default("draft").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("sponsored_challenges_campus_idx").on(table.campusId)]
);

export const challengeEntries = pgTable(
  "challenge_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    challengeId: uuid("challenge_id")
      .notNull()
      .references(() => sponsoredChallenges.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    mediaUrl: text("media_url"),
    status: entryStatusEnum("status").default("submitted").notNull(),
    score: integer("score"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("challenge_entries_challenge_user_uq").on(
      table.challengeId,
      table.userId
    ),
  ]
);

/* =========================================================
   14. SAFE PAYMENTS / ESCROW
   ========================================================= */

export const escrowTransactions = pgTable(
  "escrow_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tradeDealId: uuid("trade_deal_id")
      .notNull()
      .unique()
      .references(() => tradeDeals.id, { onDelete: "cascade" }),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountKes: integer("amount_kes").notNull(),
    feeKes: integer("fee_kes").default(0).notNull(),
    status: escrowStatusEnum("status").default("pending").notNull(),
    fundedAt: timestamp("funded_at", { withTimezone: true }),
    releasedAt: timestamp("released_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("escrow_status_idx").on(table.status)]
);

export const disputes = pgTable(
  "disputes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    escrowId: uuid("escrow_id").references(() => escrowTransactions.id, {
      onDelete: "set null",
    }),
    tradeDealId: uuid("trade_deal_id").references(() => tradeDeals.id, {
      onDelete: "set null",
    }),
    openedById: uuid("opened_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    againstUserId: uuid("against_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 255 }).notNull(),
    description: text("description"),
    status: disputeStatusEnum("status").default("open").notNull(),
    resolutionNotes: text("resolution_notes"),
    resolvedById: uuid("resolved_by_id").references(() => users.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("disputes_status_idx").on(table.status)]
);

/* =========================================================
   15. CHAT & NOTIFICATIONS
   ========================================================= */

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    type: conversationTypeEnum("type").default("direct").notNull(),
    listingId: uuid("listing_id").references(() => listings.id, {
      onDelete: "set null",
    }),
    tradeDealId: uuid("trade_deal_id").references(() => tradeDeals.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("conversations_listing_idx").on(table.listingId),
    index("conversations_trade_deal_idx").on(table.tradeDealId),
  ]
);

export const conversationParticipants = pgTable(
  "conversation_participants",
  {
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
    isMuted: boolean("is_muted").default(false).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.userId] }),
    index("conversation_participants_user_idx").on(table.userId),
  ]
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body"),
    messageType: messageTypeEnum("message_type").default("text").notNull(),
    attachmentUrl: text("attachment_url"),
    offerId: uuid("offer_id").references(() => offers.id, { onDelete: "set null" }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("messages_conversation_created_idx").on(
      table.conversationId,
      table.createdAt
    ),
  ]
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>(),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("notifications_user_read_idx").on(table.userId, table.readAt),
    index("notifications_created_idx").on(table.createdAt),
  ]
);

/* =========================================================
   16. LOYALTY, REWARDS & GIVEAWAYS
   ========================================================= */

export const loyaltyLedger = pgTable(
  "loyalty_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    delta: integer("delta").notNull(),
    eventType: loyaltyEventTypeEnum("event_type").notNull(),
    referenceType: varchar("reference_type", { length: 60 }),
    referenceId: uuid("reference_id"),
    description: text("description"),
    balanceAfter: integer("balance_after").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("loyalty_ledger_user_idx").on(table.userId)]
);

export const rewards = pgTable("rewards", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  pointsCost: integer("points_cost").notNull(),
  sponsorBrandId: uuid("sponsor_brand_id").references(() => brands.id, {
    onDelete: "set null",
  }),
  stock: integer("stock").default(0).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const rewardRedemptions = pgTable(
  "reward_redemptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rewardId: uuid("reward_id")
      .notNull()
      .references(() => rewards.id, { onDelete: "cascade" }),
    pointsSpent: integer("points_spent").notNull(),
    status: redemptionStatusEnum("status").default("pending").notNull(),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("reward_redemptions_user_idx").on(table.userId)]
);

export const giveaways = pgTable(
  "giveaways",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    brandId: uuid("brand_id").references(() => brands.id, { onDelete: "set null" }),
    campusId: uuid("campus_id").references(() => campuses.id, {
      onDelete: "set null",
    }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    prizeDescription: text("prize_description"),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: giveawayStatusEnum("status").default("draft").notNull(),
    winnerId: uuid("winner_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("giveaways_campus_status_idx").on(table.campusId, table.status)]
);

export const giveawayEntries = pgTable(
  "giveaway_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    giveawayId: uuid("giveaway_id")
      .notNull()
      .references(() => giveaways.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    entryCount: integer("entry_count").default(1).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("giveaway_entries_giveaway_user_uq").on(
      table.giveawayId,
      table.userId
    ),
  ]
);

/* =========================================================
   17. GIGS & INTERNSHIPS
   ========================================================= */

export const opportunities = pgTable(
  "opportunities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    postedById: uuid("posted_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id").references(() => campuses.id, {
      onDelete: "set null",
    }),
    type: opportunityTypeEnum("type").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    organization: varchar("organization", { length: 255 }),
    description: text("description").notNull(),
    location: varchar("location", { length: 255 }),
    stipendKes: integer("stipend_kes"),
    deadline: timestamp("deadline", { withTimezone: true }),
    status: opportunityStatusEnum("status").default("open").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("opportunities_campus_status_idx").on(table.campusId, table.status)]
);

export const opportunityApplications = pgTable(
  "opportunity_applications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    applicantId: uuid("applicant_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    coverLetter: text("cover_letter"),
    status: applicationStatusEnum("status").default("submitted").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("opportunity_applications_opportunity_user_uq").on(
      table.opportunityId,
      table.applicantId
    ),
  ]
);

/* =========================================================
   18. DELIVERY
   ========================================================= */

export const deliveries = pgTable(
  "deliveries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tradeDealId: uuid("trade_deal_id")
      .notNull()
      .unique()
      .references(() => tradeDeals.id, { onDelete: "cascade" }),
    courierUserId: uuid("courier_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    pickupAddress: text("pickup_address").notNull(),
    dropoffAddress: text("dropoff_address").notNull(),
    feeKes: integer("fee_kes").default(0).notNull(),
    status: deliveryStatusEnum("status").default("requested").notNull(),
    requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    pickedUpAt: timestamp("picked_up_at", { withTimezone: true }),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("deliveries_status_idx").on(table.status)]
);

/* =========================================================
   18b. BUSINESSES & PAID CAMPUS / NATIONWIDE PROMOTIONS
   ========================================================= */
export const businesses = pgTable(
  "businesses",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    // when scope = 'campus', this must be set; when scope = 'countrywide', must be NULL
    primaryCampusId: uuid("primary_campus_id").references(() => campuses.id, { onDelete: "set null" }),
    scope: businessScopeEnum("scope").default("campus").notNull(),                             // ← NEW
    name: varchar("name", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    description: text("description"),
    productsSummary: text("products_summary"),                                                 // ← NEW  (short "what we sell")
    logoUrl: text("logo_url"),
    coverUrl: text("cover_url"),
    phone: varchar("phone", { length: 20 }),
    whatsapp: varchar("whatsapp", { length: 20 }),
    email: varchar("email", { length: 255 }),
    website: varchar("website", { length: 255 }),
    address: text("address"),
    isVerified: boolean("is_verified").default(false).notNull(),
    status: businessStatusEnum("status").default("pending").notNull(),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }).default("0").notNull(),
    ratingCount: integer("rating_count").default(0).notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("businesses_owner_idx").on(table.ownerId),
    index("businesses_category_idx").on(table.categoryId),
    index("businesses_status_idx").on(table.status),
    index("businesses_scope_idx").on(table.scope),                                             // ← NEW
    check(
      "businesses_countrywide_has_no_campus",
      sql`scope <> 'countrywide' OR primary_campus_id IS NULL`
    ),                                                                                          // ← NEW
  ]
);

export const businessProducts = pgTable(
  "business_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description"),
    priceKes: integer("price_kes"),
    isNegotiable: boolean("is_negotiable").default(false).notNull(),
    stock: integer("stock").default(0).notNull(),
    coverImageUrl: text("cover_image_url"),
    isActive: boolean("is_active").default(true).notNull(),
    ratingAvg: numeric("rating_avg", { precision: 3, scale: 2 }).default("0").notNull(),
    ratingCount: integer("rating_count").default(0).notNull(),
    viewCount: integer("view_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("business_products_business_idx").on(table.businessId),
    index("business_products_category_idx").on(table.categoryId),
    uniqueIndex("business_products_business_slug_uq").on(table.businessId, table.slug),
  ]
);

export const businessProductImages = pgTable(
  "business_product_images",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    productId: uuid("product_id")
      .notNull()
      .references(() => businessProducts.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    isCover: boolean("is_cover").default(false).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("business_product_images_product_idx").on(table.productId)]
);

export const businessCampaigns = pgTable(
  "business_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    businessId: uuid("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    createdById: uuid("created_by_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    targetScope: campaignTargetScopeEnum("target_scope").notNull(),
    placement: campaignPlacementEnum("placement").default("product_spotlight").notNull(),
    amountKes: integer("amount_kes").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    status: campaignStatusEnum("status").default("draft").notNull(),
    impressionCount: integer("impression_count").default(0).notNull(),
    clickCount: integer("click_count").default(0).notNull(),
    callCount: integer("call_count").default(0).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
  },
  (table) => [
    index("business_campaigns_business_idx").on(table.businessId),
    index("business_campaigns_status_idx").on(table.status),
    index("business_campaigns_scope_status_idx").on(table.targetScope, table.status),
  ]
);

export const businessCampaignCampuses = pgTable(
  "business_campaign_campuses",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => businessCampaigns.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.campaignId, table.campusId] }),
    index("business_campaign_campuses_campus_idx").on(table.campusId),
  ]
);

export const businessCampaignProducts = pgTable(
  "business_campaign_products",
  {
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => businessCampaigns.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => businessProducts.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.campaignId, table.productId] }),
    index("business_campaign_products_product_idx").on(table.productId),
  ]
);

/* =========================================================
   19. ADMIN / AMBASSADORS
   ========================================================= */

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    action: varchar("action", { length: 120 }).notNull(),
    targetType: varchar("target_type", { length: 60 }),
    targetId: uuid("target_id"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("admin_audit_logs_admin_idx").on(table.adminId)]
);

export const campusAmbassadors = pgTable(
  "campus_ambassadors",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    campusId: uuid("campus_id")
      .notNull()
      .references(() => campuses.id, { onDelete: "cascade" }),
    commissionRate: numeric("commission_rate", { precision: 5, scale: 2 })
      .default("0")
      .notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("campus_ambassadors_user_campus_uq").on(
      table.userId,
      table.campusId
    ),
  ]
);

/* =========================================================
   20. PAYMENTS
   ========================================================= */

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    payerId: uuid("payer_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    purpose: paymentPurposeEnum("purpose").notNull(),
    amountKes: integer("amount_kes").notNull(),
    currency: varchar("currency", { length: 10 }).default("KES").notNull(),
    method: paymentMethodEnum("method").notNull(),
    status: paymentStatusEnum("status").default("pending").notNull(),
    providerRef: varchar("provider_ref", { length: 120 }).unique(),
    phone: varchar("phone", { length: 20 }),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    verificationId: uuid("verification_id").references(() => verifications.id, {
      onDelete: "set null",
    }),
    boostId: uuid("boost_id").references(() => boosts.id, { onDelete: "set null" }),
    advertisementId: uuid("advertisement_id").references(() => advertisements.id, {
      onDelete: "set null",
    }),
    broadcastId: uuid("broadcast_id").references(() => campusBroadcasts.id, {
      onDelete: "set null",
    }),
    challengeId: uuid("challenge_id").references(() => sponsoredChallenges.id, {
      onDelete: "set null",
    }),
    escrowId: uuid("escrow_id").references(() => escrowTransactions.id, {
      onDelete: "set null",
    }),
    businessCampaignId: uuid("business_campaign_id").references(() => businessCampaigns.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("payments_payer_idx").on(table.payerId),
    index("payments_status_idx").on(table.status),
    index("payments_purpose_idx").on(table.purpose),
    index("payments_business_campaign_idx").on(table.businessCampaignId),
  ]
);

/* =========================================================
   21. RELATIONS
   ========================================================= */

export const campusesRelations = relations(campuses, ({ many }) => ({
  users: many(users),
  listings: many(listings),
  serviceProviders: many(serviceProviders),
  services: many(services),
  hostels: many(hostels),
  lostFoundPosts: many(lostFoundPosts),
  projects: many(projects),
  brandDeals: many(brandDeals),
  events: many(events),
  advertisements: many(advertisements),
  campusBroadcasts: many(campusBroadcasts),
  sponsoredChallenges: many(sponsoredChallenges),
  giveaways: many(giveaways),
  opportunities: many(opportunities),
  campusAmbassadors: many(campusAmbassadors),
  businessesPrimary: many(businesses),
  businessCampaignCampuses: many(businessCampaignCampuses),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  campus: one(campuses, {
    fields: [users.campusId],
    references: [campuses.id],
  }),
  referredBy: one(users, {
    fields: [users.referredById],
    references: [users.id],
    relationName: "user_referrals",
  }),
  referrals: many(users, { relationName: "user_referrals" }),
  sessions: many(sessions),
  deviceTokens: many(deviceTokens),
  listings: many(listings, { relationName: "listing_seller" }),
  savedItems: many(savedItems),
  offersSent: many(offers, { relationName: "offer_buyer" }),
  offersReceived: many(offers, { relationName: "offer_seller" }),
  buyerDeals: many(tradeDeals, { relationName: "trade_buyer" }),
  sellerDeals: many(tradeDeals, { relationName: "trade_seller" }),
  serviceProviders: many(serviceProviders),
  hostels: many(hostels),
  lostFoundPosts: many(lostFoundPosts),
  projects: many(projects),
  sponsorInterests: many(sponsorInterests),
  brands: many(brands),
  events: many(events),
  reviewsWritten: many(reviews, { relationName: "review_writer" }),
  reviewsReceived: many(reviews, { relationName: "review_reviewee" }),
  reviewReplies: many(reviewReplies),
  verifications: many(verifications),
  verificationsReviewed: many(verifications, {
    relationName: "verification_reviewer",
  }),
  reportsMade: many(reports, { relationName: "report_reporter" }),
  reportsReviewed: many(reports, { relationName: "report_reviewer" }),
  reportsAgainst: many(reports, { relationName: "report_target_user" }),
  moderationActions: many(moderationActions, { relationName: "moderation_admin" }),
  moderationTargetActions: many(moderationActions, {
    relationName: "moderation_target_user",
  }),
  karmaEvents: many(karmaEvents),
  subscriptions: many(subscriptions),
  boosts: many(boosts),
  advertisements: many(advertisements),
  campusBroadcasts: many(campusBroadcasts),
  challengeEntries: many(challengeEntries),
  escrowBuyer: many(escrowTransactions, { relationName: "escrow_buyer" }),
  escrowSeller: many(escrowTransactions, { relationName: "escrow_seller" }),
  disputesOpened: many(disputes, { relationName: "dispute_opener" }),
  disputesAgainst: many(disputes, { relationName: "dispute_against" }),
  disputesResolved: many(disputes, { relationName: "dispute_resolver" }),
  conversations: many(conversationParticipants),
  messages: many(messages),
  notifications: many(notifications),
  loyaltyLedger: many(loyaltyLedger),
  rewardRedemptions: many(rewardRedemptions),
  giveawayEntries: many(giveawayEntries),
  giveawaysWon: many(giveaways, { relationName: "giveaway_winner" }),
  opportunitiesPosted: many(opportunities),
  opportunityApplications: many(opportunityApplications),
  deliveriesAsCourier: many(deliveries, { relationName: "delivery_courier" }),
  adminAuditLogs: many(adminAuditLogs),
  campusAmbassadorships: many(campusAmbassadors),
  payments: many(payments),
  businesses: many(businesses),
  businessCampaignsCreated: many(businessCampaigns, { relationName: "business_campaign_creator" }),
}));

export const otpCodesRelations = relations(otpCodes, ({ one }) => ({
  user: one(users, {
    fields: [otpCodes.phone],
    references: [users.phone],
    relationName: "otp_phone",
  }),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const deviceTokensRelations = relations(deviceTokens, ({ one }) => ({
  user: one(users, { fields: [deviceTokens.userId], references: [users.id] }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  parent: one(categories, {
    fields: [categories.parentId],
    references: [categories.id],
    relationName: "category_parent",
  }),
  children: many(categories, { relationName: "category_parent" }),
  listings: many(listings),
  serviceProviders: many(serviceProviders),
  services: many(services),
  businesses: many(businesses),
  businessProducts: many(businessProducts),
}));

export const listingsRelations = relations(listings, ({ one, many }) => ({
  seller: one(users, {
    fields: [listings.sellerId],
    references: [users.id],
    relationName: "listing_seller",
  }),
  campus: one(campuses, {
    fields: [listings.campusId],
    references: [campuses.id],
  }),
  category: one(categories, {
    fields: [listings.categoryId],
    references: [categories.id],
  }),
  images: many(listingImages),
  offers: many(offers),
  tradeDeals: many(tradeDeals),
  reviews: many(reviews),
  conversations: many(conversations),
  reports: many(reports),
}));

export const listingImagesRelations = relations(listingImages, ({ one }) => ({
  listing: one(listings, {
    fields: [listingImages.listingId],
    references: [listings.id],
  }),
}));

export const savedItemsRelations = relations(savedItems, ({ one }) => ({
  user: one(users, { fields: [savedItems.userId], references: [users.id] }),
}));

export const offersRelations = relations(offers, ({ one, many }) => ({
  listing: one(listings, {
    fields: [offers.listingId],
    references: [listings.id],
  }),
  buyer: one(users, {
    fields: [offers.buyerId],
    references: [users.id],
    relationName: "offer_buyer",
  }),
  seller: one(users, {
    fields: [offers.sellerId],
    references: [users.id],
    relationName: "offer_seller",
  }),
  parentOffer: one(offers, {
    fields: [offers.parentOfferId],
    references: [offers.id],
    relationName: "offer_parent",
  }),
  counterOffers: many(offers, { relationName: "offer_parent" }),
  tradeDeals: many(tradeDeals),
  messages: many(messages),
}));

export const tradeDealsRelations = relations(tradeDeals, ({ one, many }) => ({
  listing: one(listings, {
    fields: [tradeDeals.listingId],
    references: [listings.id],
  }),
  buyer: one(users, {
    fields: [tradeDeals.buyerId],
    references: [users.id],
    relationName: "trade_buyer",
  }),
  seller: one(users, {
    fields: [tradeDeals.sellerId],
    references: [users.id],
    relationName: "trade_seller",
  }),
  offer: one(offers, {
    fields: [tradeDeals.offerId],
    references: [offers.id],
  }),
  escrow: one(escrowTransactions),
  conversation: one(conversations),
  delivery: one(deliveries),
  disputes: many(disputes),
}));

export const serviceProvidersRelations = relations(
  serviceProviders,
  ({ one, many }) => ({
    owner: one(users, {
      fields: [serviceProviders.ownerId],
      references: [users.id],
    }),
    campus: one(campuses, {
      fields: [serviceProviders.campusId],
      references: [campuses.id],
    }),
    category: one(categories, {
      fields: [serviceProviders.categoryId],
      references: [categories.id],
    }),
    services: many(services),
  })
);

export const servicesRelations = relations(services, ({ one, many }) => ({
  provider: one(serviceProviders, {
    fields: [services.providerId],
    references: [serviceProviders.id],
  }),
  campus: one(campuses, {
    fields: [services.campusId],
    references: [campuses.id],
  }),
  category: one(categories, {
    fields: [services.categoryId],
    references: [categories.id],
  }),
  images: many(serviceImages),
  reviews: many(reviews),
  reports: many(reports),
}));

export const serviceImagesRelations = relations(serviceImages, ({ one }) => ({
  service: one(services, {
    fields: [serviceImages.serviceId],
    references: [services.id],
  }),
}));

export const amenitiesRelations = relations(amenities, ({ many }) => ({
  hostels: many(hostelAmenities),
}));

export const hostelsRelations = relations(hostels, ({ one, many }) => ({
  owner: one(users, { fields: [hostels.ownerId], references: [users.id] }),
  campus: one(campuses, {
    fields: [hostels.campusId],
    references: [campuses.id],
  }),
  images: many(hostelImages),
  amenities: many(hostelAmenities),
  reviews: many(reviews),
  reports: many(reports),
}));

export const hostelImagesRelations = relations(hostelImages, ({ one }) => ({
  hostel: one(hostels, {
    fields: [hostelImages.hostelId],
    references: [hostels.id],
  }),
}));

export const hostelAmenitiesRelations = relations(hostelAmenities, ({ one }) => ({
  hostel: one(hostels, {
    fields: [hostelAmenities.hostelId],
    references: [hostels.id],
  }),
  amenity: one(amenities, {
    fields: [hostelAmenities.amenityId],
    references: [amenities.id],
  }),
}));

export const lostFoundPostsRelations = relations(lostFoundPosts, ({ one }) => ({
  user: one(users, {
    fields: [lostFoundPosts.userId],
    references: [users.id],
  }),
  campus: one(campuses, {
    fields: [lostFoundPosts.campusId],
    references: [campuses.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  student: one(users, {
    fields: [projects.studentId],
    references: [users.id],
  }),
  campus: one(campuses, {
    fields: [projects.campusId],
    references: [campuses.id],
  }),
  media: many(projectMedia),
  sponsorInterests: many(sponsorInterests),
  challengeEntries: many(challengeEntries),
  reports: many(reports),
}));

export const projectMediaRelations = relations(projectMedia, ({ one }) => ({
  project: one(projects, {
    fields: [projectMedia.projectId],
    references: [projects.id],
  }),
}));

export const sponsorInterestsRelations = relations(sponsorInterests, ({ one }) => ({
  project: one(projects, {
    fields: [sponsorInterests.projectId],
    references: [projects.id],
  }),
  sponsorUser: one(users, {
    fields: [sponsorInterests.sponsorUserId],
    references: [users.id],
  }),
  brand: one(brands, {
    fields: [sponsorInterests.brandId],
    references: [brands.id],
  }),
}));

export const brandsRelations = relations(brands, ({ one, many }) => ({
  owner: one(users, { fields: [brands.ownerId], references: [users.id] }),
  deals: many(brandDeals),
  reviews: many(reviews),
  sponsoredChallenges: many(sponsoredChallenges),
  giveaways: many(giveaways),
  rewards: many(rewards),
  sponsorInterests: many(sponsorInterests),
}));

export const brandDealsRelations = relations(brandDeals, ({ one, many }) => ({
  brand: one(brands, {
    fields: [brandDeals.brandId],
    references: [brands.id],
  }),
  campus: one(campuses, {
    fields: [brandDeals.campusId],
    references: [campuses.id],
  }),
  claims: many(dealClaims),
  reports: many(reports),
}));

export const dealClaimsRelations = relations(dealClaims, ({ one }) => ({
  deal: one(brandDeals, {
    fields: [dealClaims.dealId],
    references: [brandDeals.id],
  }),
  user: one(users, { fields: [dealClaims.userId], references: [users.id] }),
}));

export const eventsRelations = relations(events, ({ one, many }) => ({
  organizer: one(users, {
    fields: [events.organizerId],
    references: [users.id],
  }),
  campus: one(campuses, {
    fields: [events.campusId],
    references: [campuses.id],
  }),
  reports: many(reports),
}));

export const reviewsRelations = relations(reviews, ({ one, many }) => ({
  reviewer: one(users, {
    fields: [reviews.reviewerId],
    references: [users.id],
    relationName: "review_writer",
  }),
  reviewee: one(users, {
    fields: [reviews.revieweeId],
    references: [users.id],
    relationName: "review_reviewee",
  }),
  listing: one(listings, {
    fields: [reviews.listingId],
    references: [listings.id],
  }),
  service: one(services, {
    fields: [reviews.serviceId],
    references: [services.id],
  }),
  hostel: one(hostels, {
    fields: [reviews.hostelId],
    references: [hostels.id],
  }),
  brand: one(brands, {
    fields: [reviews.brandId],
    references: [brands.id],
  }),
  business: one(businesses, {
    fields: [reviews.businessId],
    references: [businesses.id],
  }),
  product: one(businessProducts, {
    fields: [reviews.productId],
    references: [businessProducts.id],
  }),
  replies: many(reviewReplies),
  reports: many(reports),
}));

export const reviewRepliesRelations = relations(reviewReplies, ({ one }) => ({
  review: one(reviews, {
    fields: [reviewReplies.reviewId],
    references: [reviews.id],
  }),
  user: one(users, { fields: [reviewReplies.userId], references: [users.id] }),
}));

export const verificationsRelations = relations(verifications, ({ one, many }) => ({
  user: one(users, {
    fields: [verifications.userId],
    references: [users.id],
    relationName: "verification_user",
  }),
  reviewedBy: one(users, {
    fields: [verifications.reviewedById],
    references: [users.id],
    relationName: "verification_reviewer",
  }),
  business: one(businesses, {
  fields: [verifications.businessId],
  references: [businesses.id],
}),
  documents: many(verificationDocuments),
  payments: many(payments),
}));

export const verificationDocumentsRelations = relations(
  verificationDocuments,
  ({ one }) => ({
    verification: one(verifications, {
      fields: [verificationDocuments.verificationId],
      references: [verifications.id],
    }),
  })
);

export const reportsRelations = relations(reports, ({ one, many }) => ({
  reporter: one(users, {
    fields: [reports.reporterId],
    references: [users.id],
    relationName: "report_reporter",
  }),
  reviewedBy: one(users, {
    fields: [reports.reviewedById],
    references: [users.id],
    relationName: "report_reviewer",
  }),
  targetUser: one(users, {
    fields: [reports.targetUserId],
    references: [users.id],
    relationName: "report_target_user",
  }),
  listing: one(listings, {
    fields: [reports.listingId],
    references: [listings.id],
  }),
  service: one(services, {
    fields: [reports.serviceId],
    references: [services.id],
  }),
  hostel: one(hostels, {
    fields: [reports.hostelId],
    references: [hostels.id],
  }),
  review: one(reviews, {
    fields: [reports.reviewId],
    references: [reviews.id],
  }),
  message: one(messages, {
    fields: [reports.messageId],
    references: [messages.id],
  }),
  project: one(projects, {
    fields: [reports.projectId],
    references: [projects.id],
  }),
  brandDeal: one(brandDeals, {
    fields: [reports.brandDealId],
    references: [brandDeals.id],
  }),
  event: one(events, {
    fields: [reports.eventId],
    references: [events.id],
  }),
  moderationActions: many(moderationActions),
}));

export const moderationActionsRelations = relations(
  moderationActions,
  ({ one }) => ({
    report: one(reports, {
      fields: [moderationActions.reportId],
      references: [reports.id],
    }),
    admin: one(users, {
      fields: [moderationActions.adminId],
      references: [users.id],
      relationName: "moderation_admin",
    }),
    targetUser: one(users, {
      fields: [moderationActions.targetUserId],
      references: [users.id],
      relationName: "moderation_target_user",
    }),
    targetListing: one(listings, {
      fields: [moderationActions.targetListingId],
      references: [listings.id],
    }),
  })
);

export const karmaEventsRelations = relations(karmaEvents, ({ one }) => ({
  user: one(users, { fields: [karmaEvents.userId], references: [users.id] }),
}));

export const subscriptionPlansRelations = relations(
  subscriptionPlans,
  ({ many }) => ({
    subscriptions: many(subscriptions),
  })
);

export const subscriptionsRelations = relations(subscriptions, ({ one, many }) => ({
  user: one(users, {
    fields: [subscriptions.userId],
    references: [users.id],
  }),
  plan: one(subscriptionPlans, {
    fields: [subscriptions.planId],
    references: [subscriptionPlans.id],
  }),
  payments: many(payments),
}));

export const boostsRelations = relations(boosts, ({ one, many }) => ({
  user: one(users, { fields: [boosts.userId], references: [users.id] }),
  payments: many(payments),
}));

export const advertisementsRelations = relations(advertisements, ({ one, many }) => ({
  advertiser: one(users, {
    fields: [advertisements.advertiserId],
    references: [users.id],
  }),
  campus: one(campuses, {
    fields: [advertisements.campusId],
    references: [campuses.id],
  }),
  payments: many(payments),
}));

export const campusBroadcastsRelations = relations(
  campusBroadcasts,
  ({ one, many }) => ({
    sender: one(users, {
      fields: [campusBroadcasts.senderId],
      references: [users.id],
    }),
    campus: one(campuses, {
      fields: [campusBroadcasts.campusId],
      references: [campuses.id],
    }),
    payments: many(payments),
  })
);

export const sponsoredChallengesRelations = relations(
  sponsoredChallenges,
  ({ one, many }) => ({
    brand: one(brands, {
      fields: [sponsoredChallenges.brandId],
      references: [brands.id],
    }),
    campus: one(campuses, {
      fields: [sponsoredChallenges.campusId],
      references: [campuses.id],
    }),
    entries: many(challengeEntries),
    payments: many(payments),
  })
);

export const challengeEntriesRelations = relations(
  challengeEntries,
  ({ one }) => ({
    challenge: one(sponsoredChallenges, {
      fields: [challengeEntries.challengeId],
      references: [sponsoredChallenges.id],
    }),
    user: one(users, {
      fields: [challengeEntries.userId],
      references: [users.id],
    }),
    project: one(projects, {
      fields: [challengeEntries.projectId],
      references: [projects.id],
    }),
  })
);

export const escrowTransactionsRelations = relations(
  escrowTransactions,
  ({ one, many }) => ({
    tradeDeal: one(tradeDeals, {
      fields: [escrowTransactions.tradeDealId],
      references: [tradeDeals.id],
    }),
    buyer: one(users, {
      fields: [escrowTransactions.buyerId],
      references: [users.id],
      relationName: "escrow_buyer",
    }),
    seller: one(users, {
      fields: [escrowTransactions.sellerId],
      references: [users.id],
      relationName: "escrow_seller",
    }),
    disputes: many(disputes),
    payments: many(payments),
  })
);

export const disputesRelations = relations(disputes, ({ one }) => ({
  escrow: one(escrowTransactions, {
    fields: [disputes.escrowId],
    references: [escrowTransactions.id],
  }),
  tradeDeal: one(tradeDeals, {
    fields: [disputes.tradeDealId],
    references: [tradeDeals.id],
  }),
  openedBy: one(users, {
    fields: [disputes.openedById],
    references: [users.id],
    relationName: "dispute_opener",
  }),
  againstUser: one(users, {
    fields: [disputes.againstUserId],
    references: [users.id],
    relationName: "dispute_against",
  }),
  resolvedBy: one(users, {
    fields: [disputes.resolvedById],
    references: [users.id],
    relationName: "dispute_resolver",
  }),
}));

export const conversationsRelations = relations(
  conversations,
  ({ one, many }) => ({
    listing: one(listings, {
      fields: [conversations.listingId],
      references: [listings.id],
    }),
    tradeDeal: one(tradeDeals, {
      fields: [conversations.tradeDealId],
      references: [tradeDeals.id],
    }),
    participants: many(conversationParticipants),
    messages: many(messages),
  })
);

export const conversationParticipantsRelations = relations(
  conversationParticipants,
  ({ one }) => ({
    conversation: one(conversations, {
      fields: [conversationParticipants.conversationId],
      references: [conversations.id],
    }),
    user: one(users, {
      fields: [conversationParticipants.userId],
      references: [users.id],
    }),
  })
);

export const messagesRelations = relations(messages, ({ one, many }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
  sender: one(users, {
    fields: [messages.senderId],
    references: [users.id],
  }),
  offer: one(offers, {
    fields: [messages.offerId],
    references: [offers.id],
  }),
  reports: many(reports),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
}));

export const loyaltyLedgerRelations = relations(loyaltyLedger, ({ one }) => ({
  user: one(users, {
    fields: [loyaltyLedger.userId],
    references: [users.id],
  }),
}));

export const rewardsRelations = relations(rewards, ({ one, many }) => ({
  sponsorBrand: one(brands, {
    fields: [rewards.sponsorBrandId],
    references: [brands.id],
  }),
  redemptions: many(rewardRedemptions),
}));

export const rewardRedemptionsRelations = relations(
  rewardRedemptions,
  ({ one }) => ({
    user: one(users, {
      fields: [rewardRedemptions.userId],
      references: [users.id],
    }),
    reward: one(rewards, {
      fields: [rewardRedemptions.rewardId],
      references: [rewards.id],
    }),
  })
);

export const giveawaysRelations = relations(giveaways, ({ one, many }) => ({
  brand: one(brands, {
    fields: [giveaways.brandId],
    references: [brands.id],
  }),
  campus: one(campuses, {
    fields: [giveaways.campusId],
    references: [campuses.id],
  }),
  winner: one(users, {
    fields: [giveaways.winnerId],
    references: [users.id],
    relationName: "giveaway_winner",
  }),
  entries: many(giveawayEntries),
}));

export const giveawayEntriesRelations = relations(giveawayEntries, ({ one }) => ({
  giveaway: one(giveaways, {
    fields: [giveawayEntries.giveawayId],
    references: [giveaways.id],
  }),
  user: one(users, {
    fields: [giveawayEntries.userId],
    references: [users.id],
  }),
}));

export const opportunitiesRelations = relations(opportunities, ({ one, many }) => ({
  postedBy: one(users, {
    fields: [opportunities.postedById],
    references: [users.id],
  }),
  campus: one(campuses, {
    fields: [opportunities.campusId],
    references: [campuses.id],
  }),
  applications: many(opportunityApplications),
}));

export const opportunityApplicationsRelations = relations(
  opportunityApplications,
  ({ one }) => ({
    opportunity: one(opportunities, {
      fields: [opportunityApplications.opportunityId],
      references: [opportunities.id],
    }),
    applicant: one(users, {
      fields: [opportunityApplications.applicantId],
      references: [users.id],
    }),
  })
);

export const deliveriesRelations = relations(deliveries, ({ one }) => ({
  tradeDeal: one(tradeDeals, {
    fields: [deliveries.tradeDealId],
    references: [tradeDeals.id],
  }),
  courier: one(users, {
    fields: [deliveries.courierUserId],
    references: [users.id],
    relationName: "delivery_courier",
  }),
}));

/* ---- Businesses & Paid Promotions relations ---- */

export const businessesRelations = relations(businesses, ({ one, many }) => ({
  owner: one(users, { fields: [businesses.ownerId], references: [users.id] }),
  category: one(categories, { fields: [businesses.categoryId], references: [categories.id] }),
  primaryCampus: one(campuses, { fields: [businesses.primaryCampusId], references: [campuses.id] }),
  products: many(businessProducts),
  campaigns: many(businessCampaigns),
  reviews: many(reviews),
}));

export const businessProductsRelations = relations(businessProducts, ({ one, many }) => ({
  business: one(businesses, { fields: [businessProducts.businessId], references: [businesses.id] }),
  category: one(categories, { fields: [businessProducts.categoryId], references: [categories.id] }),
  images: many(businessProductImages),
  campaigns: many(businessCampaignProducts),
  reviews: many(reviews),
}));
export const businessProductImagesRelations = relations(businessProductImages, ({ one }) => ({
  product: one(businessProducts, { fields: [businessProductImages.productId], references: [businessProducts.id] }),
}));

export const businessCampaignsRelations = relations(businessCampaigns, ({ one, many }) => ({
  business: one(businesses, { fields: [businessCampaigns.businessId], references: [businesses.id] }),
  createdBy: one(users, {
    fields: [businessCampaigns.createdById],
    references: [users.id],
    relationName: "business_campaign_creator",
  }),
  campuses: many(businessCampaignCampuses),
  products: many(businessCampaignProducts),
  payments: many(payments),
}));

export const businessCampaignCampusesRelations = relations(businessCampaignCampuses, ({ one }) => ({
  campaign: one(businessCampaigns, { fields: [businessCampaignCampuses.campaignId], references: [businessCampaigns.id] }),
  campus: one(campuses, { fields: [businessCampaignCampuses.campusId], references: [campuses.id] }),
}));

export const businessCampaignProductsRelations = relations(businessCampaignProducts, ({ one }) => ({
  campaign: one(businessCampaigns, { fields: [businessCampaignProducts.campaignId], references: [businessCampaigns.id] }),
  product: one(businessProducts, { fields: [businessCampaignProducts.productId], references: [businessProducts.id] }),
}));

/* ---- Admin / Ambassadors relations ---- */

export const adminAuditLogsRelations = relations(adminAuditLogs, ({ one }) => ({
  admin: one(users, {
    fields: [adminAuditLogs.adminId],
    references: [users.id],
  }),
}));

export const campusAmbassadorsRelations = relations(
  campusAmbassadors,
  ({ one }) => ({
    user: one(users, {
      fields: [campusAmbassadors.userId],
      references: [users.id],
    }),
    campus: one(campuses, {
      fields: [campusAmbassadors.campusId],
      references: [campuses.id],
    }),
  })
);

/* ---- Payments relations ---- */

export const paymentsRelations = relations(payments, ({ one }) => ({
  payer: one(users, { fields: [payments.payerId], references: [users.id] }),
  subscription: one(subscriptions, {
    fields: [payments.subscriptionId],
    references: [subscriptions.id],
  }),
  verification: one(verifications, {
    fields: [payments.verificationId],
    references: [verifications.id],
  }),
  boost: one(boosts, {
    fields: [payments.boostId],
    references: [boosts.id],
  }),
  advertisement: one(advertisements, {
    fields: [payments.advertisementId],
    references: [advertisements.id],
  }),
  broadcast: one(campusBroadcasts, {
    fields: [payments.broadcastId],
    references: [campusBroadcasts.id],
  }),
  challenge: one(sponsoredChallenges, {
    fields: [payments.challengeId],
    references: [sponsoredChallenges.id],
  }),
  escrow: one(escrowTransactions, {
    fields: [payments.escrowId],
    references: [escrowTransactions.id],
  }),
  businessCampaign: one(businessCampaigns, {
    fields: [payments.businessCampaignId],
    references: [businessCampaigns.id],
  }),
}));

/* =========================================================
   22. INFERRED TYPES
   ========================================================= */

/* ---------- 1.1 Identity ---------- */

export type TSelectCampus = typeof campuses.$inferSelect;
export type TInsertCampus = typeof campuses.$inferInsert;

export type TSelectUser = typeof users.$inferSelect;
export type TInsertUser = typeof users.$inferInsert;

export type TSelectOtpCode = typeof otpCodes.$inferSelect;
export type TInsertOtpCode = typeof otpCodes.$inferInsert;

export type TSelectSession = typeof sessions.$inferSelect;
export type TInsertSession = typeof sessions.$inferInsert;

export type TSelectDeviceToken = typeof deviceTokens.$inferSelect;
export type TInsertDeviceToken = typeof deviceTokens.$inferInsert;

/* ---------- 1.2 Taxonomy ---------- */

export type TSelectCategory = typeof categories.$inferSelect;
export type TInsertCategory = typeof categories.$inferInsert;

/* ---------- 1.3 Marketplace ---------- */

export type TSelectListing = typeof listings.$inferSelect;
export type TInsertListing = typeof listings.$inferInsert;

export type TSelectListingImage = typeof listingImages.$inferSelect;
export type TInsertListingImage = typeof listingImages.$inferInsert;

export type TSelectSavedItem = typeof savedItems.$inferSelect;
export type TInsertSavedItem = typeof savedItems.$inferInsert;

export type TSelectOffer = typeof offers.$inferSelect;
export type TInsertOffer = typeof offers.$inferInsert;

export type TSelectTradeDeal = typeof tradeDeals.$inferSelect;
export type TInsertTradeDeal = typeof tradeDeals.$inferInsert;

/* ---------- 1.4 Services ---------- */

export type TSelectServiceProvider = typeof serviceProviders.$inferSelect;
export type TInsertServiceProvider = typeof serviceProviders.$inferInsert;

export type TSelectService = typeof services.$inferSelect;
export type TInsertService = typeof services.$inferInsert;

export type TSelectServiceImage = typeof serviceImages.$inferSelect;
export type TInsertServiceImage = typeof serviceImages.$inferInsert;

/* ---------- 1.5 Hostels ---------- */

export type TSelectAmenity = typeof amenities.$inferSelect;
export type TInsertAmenity = typeof amenities.$inferInsert;

export type TSelectHostel = typeof hostels.$inferSelect;
export type TInsertHostel = typeof hostels.$inferInsert;

export type TSelectHostelImage = typeof hostelImages.$inferSelect;
export type TInsertHostelImage = typeof hostelImages.$inferInsert;

export type TSelectHostelAmenity = typeof hostelAmenities.$inferSelect;
export type TInsertHostelAmenity = typeof hostelAmenities.$inferInsert;

/* ---------- 1.6 Lost & Found ---------- */

export type TSelectLostFoundPost = typeof lostFoundPosts.$inferSelect;
export type TInsertLostFoundPost = typeof lostFoundPosts.$inferInsert;

/* ---------- 1.7 Innovation Hub ---------- */

export type TSelectProject = typeof projects.$inferSelect;
export type TInsertProject = typeof projects.$inferInsert;

export type TSelectProjectMedia = typeof projectMedia.$inferSelect;
export type TInsertProjectMedia = typeof projectMedia.$inferInsert;

export type TSelectSponsorInterest = typeof sponsorInterests.$inferSelect;
export type TInsertSponsorInterest = typeof sponsorInterests.$inferInsert;

/* ---------- 1.8 Brands & Deals ---------- */

export type TSelectBrand = typeof brands.$inferSelect;
export type TInsertBrand = typeof brands.$inferInsert;

export type TSelectBrandDeal = typeof brandDeals.$inferSelect;
export type TInsertBrandDeal = typeof brandDeals.$inferInsert;

export type TSelectDealClaim = typeof dealClaims.$inferSelect;
export type TInsertDealClaim = typeof dealClaims.$inferInsert;

/* ---------- 1.9 Events ---------- */

export type TSelectEvent = typeof events.$inferSelect;
export type TInsertEvent = typeof events.$inferInsert;

/* ---------- 1.10 Chat ---------- */

export type TSelectConversation = typeof conversations.$inferSelect;
export type TInsertConversation = typeof conversations.$inferInsert;

export type TSelectConversationParticipant = typeof conversationParticipants.$inferSelect;
export type TInsertConversationParticipant = typeof conversationParticipants.$inferInsert;

export type TSelectMessage = typeof messages.$inferSelect;
export type TInsertMessage = typeof messages.$inferInsert;

/* ---------- 1.11 Verification ---------- */

export type TSelectVerification = typeof verifications.$inferSelect;
export type TInsertVerification = typeof verifications.$inferInsert;

export type TSelectVerificationDocument = typeof verificationDocuments.$inferSelect;
export type TInsertVerificationDocument = typeof verificationDocuments.$inferInsert;

/* ---------- 1.12 Notifications ---------- */

export type TSelectNotification = typeof notifications.$inferSelect;
export type TInsertNotification = typeof notifications.$inferInsert;

/* ---------- 1.13 Businesses & Products ---------- */

export type TSelectBusiness = typeof businesses.$inferSelect;
export type TInsertBusiness = typeof businesses.$inferInsert;

export type TSelectBusinessProduct = typeof businessProducts.$inferSelect;
export type TInsertBusinessProduct = typeof businessProducts.$inferInsert;

export type TSelectBusinessProductImage = typeof businessProductImages.$inferSelect;
export type TInsertBusinessProductImage = typeof businessProductImages.$inferInsert;

/* =========================================================
   🟠 PHASE 2 — MONETIZATION
   ========================================================= */

/* ---------- 2.1 Paid Campaigns ---------- */

export type TSelectBusinessCampaign = typeof businessCampaigns.$inferSelect;
export type TInsertBusinessCampaign = typeof businessCampaigns.$inferInsert;

export type TSelectBusinessCampaignCampus = typeof businessCampaignCampuses.$inferSelect;
export type TInsertBusinessCampaignCampus = typeof businessCampaignCampuses.$inferInsert;

export type TSelectBusinessCampaignProduct = typeof businessCampaignProducts.$inferSelect;
export type TInsertBusinessCampaignProduct = typeof businessCampaignProducts.$inferInsert;

/* ---------- 2.2 Subscriptions ---------- */

export type TSelectSubscriptionPlan = typeof subscriptionPlans.$inferSelect;
export type TInsertSubscriptionPlan = typeof subscriptionPlans.$inferInsert;

export type TSelectSubscription = typeof subscriptions.$inferSelect;
export type TInsertSubscription = typeof subscriptions.$inferInsert;

/* ---------- 2.3 Boosts ---------- */

export type TSelectBoost = typeof boosts.$inferSelect;
export type TInsertBoost = typeof boosts.$inferInsert;

/* ---------- 2.4 Advertisements ---------- */

export type TSelectAdvertisement = typeof advertisements.$inferSelect;
export type TInsertAdvertisement = typeof advertisements.$inferInsert;

/* ---------- 2.5 Broadcasts ---------- */

export type TSelectCampusBroadcast = typeof campusBroadcasts.$inferSelect;
export type TInsertCampusBroadcast = typeof campusBroadcasts.$inferInsert;

/* ---------- 2.6 Sponsored Challenges ---------- */

export type TSelectSponsoredChallenge = typeof sponsoredChallenges.$inferSelect;
export type TInsertSponsoredChallenge = typeof sponsoredChallenges.$inferInsert;

export type TSelectChallengeEntry = typeof challengeEntries.$inferSelect;
export type TInsertChallengeEntry = typeof challengeEntries.$inferInsert;

/* =========================================================
   🔴 PHASE 3 — SCALE
   ========================================================= */

/* ---------- 3.1 Escrow & Disputes ---------- */

export type TSelectEscrowTransaction = typeof escrowTransactions.$inferSelect;
export type TInsertEscrowTransaction = typeof escrowTransactions.$inferInsert;

export type TSelectDispute = typeof disputes.$inferSelect;
export type TInsertDispute = typeof disputes.$inferInsert;

/* ---------- 3.2 Delivery ---------- */

export type TSelectDelivery = typeof deliveries.$inferSelect;
export type TInsertDelivery = typeof deliveries.$inferInsert;

/* ---------- 3.3 Loyalty ---------- */

export type TSelectKarmaEvent = typeof karmaEvents.$inferSelect;
export type TInsertKarmaEvent = typeof karmaEvents.$inferInsert;

export type TSelectLoyaltyLedger = typeof loyaltyLedger.$inferSelect;
export type TInsertLoyaltyLedger = typeof loyaltyLedger.$inferInsert;

export type TSelectReward = typeof rewards.$inferSelect;
export type TInsertReward = typeof rewards.$inferInsert;

export type TSelectRewardRedemption = typeof rewardRedemptions.$inferSelect;
export type TInsertRewardRedemption = typeof rewardRedemptions.$inferInsert;

/* ---------- 3.4 Giveaways ---------- */

export type TSelectGiveaway = typeof giveaways.$inferSelect;
export type TInsertGiveaway = typeof giveaways.$inferInsert;

export type TSelectGiveawayEntry = typeof giveawayEntries.$inferSelect;
export type TInsertGiveawayEntry = typeof giveawayEntries.$inferInsert;

/* ---------- 3.5 Gigs & Internships ---------- */

export type TSelectOpportunity = typeof opportunities.$inferSelect;
export type TInsertOpportunity = typeof opportunities.$inferInsert;

export type TSelectOpportunityApplication = typeof opportunityApplications.$inferSelect;
export type TInsertOpportunityApplication = typeof opportunityApplications.$inferInsert;

/* ---------- 3.6 Admin & Ambassadors ---------- */

export type TSelectAdminAuditLog = typeof adminAuditLogs.$inferSelect;
export type TInsertAdminAuditLog = typeof adminAuditLogs.$inferInsert;

export type TSelectCampusAmbassador = typeof campusAmbassadors.$inferSelect;
export type TInsertCampusAmbassador = typeof campusAmbassadors.$inferInsert;

/* =========================================================
   🌉 BRIDGING — Cross-cutting
   ========================================================= */

export type TSelectReview = typeof reviews.$inferSelect;
export type TInsertReview = typeof reviews.$inferInsert;

export type TSelectReviewReply = typeof reviewReplies.$inferSelect;
export type TInsertReviewReply = typeof reviewReplies.$inferInsert;

export type TSelectReport = typeof reports.$inferSelect;
export type TInsertReport = typeof reports.$inferInsert;

export type TSelectModerationAction = typeof moderationActions.$inferSelect;
export type TInsertModerationAction = typeof moderationActions.$inferInsert;

export type TSelectPayment = typeof payments.$inferSelect;
export type TInsertPayment = typeof payments.$inferInsert;