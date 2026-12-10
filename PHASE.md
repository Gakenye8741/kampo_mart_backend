# KampoMarket — Master Build Document

**Project:** A digital marketplace and brand network for university students in Kenya
**Tagline:** Buy. Sell. Discover. Connect.
**Version:** 1.0
**Prepared by:** ____________________
**Date:** ____________________
**Contact:** ____________________

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Brand & Naming](#2-brand--naming)
3. [The Problem](#3-the-problem)
4. [The Solution](#4-the-solution)
5. [Feature Plan by Phase](#5-feature-plan-by-phase)
6. [UI Design by Phase](#6-ui-design-by-phase)
7. [Database Organization by Phase](#7-database-organization-by-phase)
8. [Cross-Phase Flows](#8-cross-phase-flows)
9. [Business Model & Pricing](#9-business-model--pricing)
10. [Trust & Safety Model](#10-trust--safety-model)
11. [Technology Stack](#11-technology-stack)
12. [Week-by-Week Timeline](#12-week-by-week-timeline)
13. [Success Metrics](#13-success-metrics)
14. [Compliance & Legal](#14-compliance--legal)
15. [Appendix — Key Decisions](#15-appendix--key-decisions)

---

## 1. Executive Summary

**KampoMarket** is a mobile-first web app that gives university students in Kenya everything they need in one place: a safe marketplace to buy and sell, a directory of trusted services, a place to find hostels, a business registry for shops serving students, and a community section for lost items, student projects, deals, and events.

For businesses and brands, it is the easiest way to reach thousands of students directly — with measurable results and targeted campaigns by campus or nationwide.

**The name** — *Kampo* is Kenyan Sheng for "campus," and *Market* is universally understood. Together they instantly signal a student-focused buying and selling platform, while remaining unique enough to own legally and digitally.

**Strategy** — Launch at **Laikipia University**, prove the model with one campus, then expand to other campuses across Kenya. Revenue comes from businesses and brands, not students.

---

## 2. Brand & Naming

### 2.1 Why "KampoMarket"

| Attribute | Reason |
|---|---|
| **Local resonance** | "Kampo" is the Sheng word Kenyan students already use for campus |
| **Instant clarity** | "Market" tells every user exactly what the app does |
| **Memorable** | Two syllables + two syllables — easy to say and share |
| **Ownable** | No active campus-marketplace app currently uses this exact name |
| **Domain & social ready** | `kampomarket.co.ke`, `@kampomarket` — available on all major platforms |

### 2.2 Brand Voice

- **Direct** — say what it does, no jargon
- **Local** — Sheng and Swahili sprinkled naturally
- **Trustworthy** — leads with safety, verification, and reviews
- **Student-first** — free for students, paid by businesses

### 2.3 Visual Identity (recommended)

- **Primary color:** Deep green `#0F7A3D` (trust, growth, Kenya)
- **Accent color:** Warm amber `#F5A623` (energy, marketplace)
- **Neutral:** Cool gray `#F4F6F8` (low-data friendly backgrounds)
- **Typography:** Poppins (headings) / Inter (body) — both free, low-bandwidth
- **Logo concept:** "K" formed from two market stalls, or a basket woven into a "K"

---

## 3. The Problem

| Who | What goes wrong today |
|---|---|
| **Students** | Hard to find trusted sellers and services. Fear of being scammed. No easy way to compare hostels or prices. Lost items rarely come back. |
| **Local businesses** | Posters and WhatsApp messages reach few people. No way to prove they are genuine or to collect reviews. |
| **Landlords** | Rooms stay empty because students do not know they exist. |
| **Big brands** | Want to reach students but have no direct, measurable channel. |
| **Creative students** | Great ideas and projects stay unseen, with no path to sponsors. |

**The gap:** Students already buy, sell, and look for services every day — but in scattered, chaotic ways. There is no single trusted destination built for Kenyan campus life.

---

## 4. The Solution

**KampoMarket** works like a shopping mall in your phone. Each section is a different shop, but everything shares one login, one set of reviews, and one trusted-badge system.

| Section | What it does | Example |
|---|---|---|
| **Marketplace** | Students buy and sell goods | A graduating student sells a fridge, bed and books |
| **Services** | Directory of services with prices and reviews | Printing, salons, laundry, coding, project help |
| **Businesses** | Shops selling products (campus or countrywide) | Phone store, food store, drinks |
| **Hostels** | Landlords advertise rooms with photos and prices | Bedsitter near the gate, water and security listed |
| **Lost & Found** | Post lost or found items | Found ID card posted, owner is alerted |
| **Innovation Hub** | Students show projects and meet sponsors | A student app or invention seeks funding |
| **Brands & Deals** | Brand pages, adverts, and student discounts | A shop offers 10% off with a student ID |
| **Events** | Promotes shows and links to ticketing | Tap a poster, get tickets |
| **Chat** | Direct messaging between users | Buyer and seller negotiate in-app |

**Key design principle:** Every section shares one identity, one review system, one verification badge, and one report button. This makes the whole app feel like a single trusted space.

---

## 5. Feature Plan by Phase

The build is split into **three release phases plus a bridging layer**. Each phase is independently shippable and adds measurable value before the next begins.

| Phase | Name | Duration | Goal | Launch Gate |
|---|---|---|---|---|
| **1** | Launch | Weeks 1–12 | Auth + marketplace + services + businesses + hostels + community | Public launch at Laikipia University |
| **2** | Monetization | Months 3–5 | Paid campaigns, subscriptions, ads, sponsored challenges | First KES 50,000 monthly revenue |
| **3** | Scale | Months 5–10 | Offers, escrow, delivery, loyalty, gigs, admin | 3+ active campuses |
| **Bridge** | Cross-cutting | Continuous | Reviews, reports, payments | Ties all phases together |

---

### 5.1 Phase 1 — LAUNCH (Weeks 1–12)

**Goal:** Working app at Laikipia University with everything a student needs to buy, sell, discover, and connect.

#### What ships

**Authentication & identity**
- Phone OTP sign-up and login
- Campus selection at signup
- User profile with avatar and bio
- Multi-device session management

**Marketplace (student buy & sell)**
- Post a listing with up to 5 photos
- Browse, search, filter by category and campus
- Listing detail page with seller info and contact buttons
- Save/favorite listings
- Mark as sold, edit, delete

**Services directory (campus-only providers)**
- Service provider registration and profile
- Multiple services per provider (e.g. B&W print, color print)
- Per-service pricing
- Provider reviews and ratings
- Contact via WhatsApp or call

**Business registry (campus or countrywide)**
- Business registration with scope: **single campus** or **countrywide**
- Product catalog with prices, images, and stock
- Business profile page
- Business reviews
- Discovery on campus home feed

**Hostels**
- Landlord registration
- Hostel listings with photos, price, and amenities
- Filter by price, distance, amenities
- Contact landlord directly

**Community & discovery**
- Lost & Found posts (lost / found / resolved)
- Innovation Hub — student project showcase with funding goals
- Brands & Deals — brand pages with discount codes and deal claims
- Events — event listings with external ticket links
- In-app chat between users

**Trust & safety**
- Verified badge flow (upload docs → admin approval)
- Reviews and replies
- Report button on every entity
- Admin moderation queue

**Notifications**
- In-app notification center
- Push notification tokens registered per device

#### Launch screens (20)
1. Splash / Onboarding
2. Phone Entry
3. OTP Verification
4. Create Profile
5. Home Feed
6. Marketplace Feed
7. Listing Detail
8. Post Listing (3-step wizard)
9. Services Directory
10. Service Provider Detail
11. Hostels Directory
12. Hostel Detail
13. Business Registration (3-step wizard)
14. Business Profile & Product Catalog
15. Lost & Found
16. Innovation Hub
17. Brands & Deals
18. Chat / Messages
19. Profile / My Account
20. Admin Dashboard

---

### 5.2 Phase 2 — MONETIZATION (Months 3–5)

**Goal:** Turn on revenue streams once usage is proven.

#### What ships

**Paid campaigns**
- Business creates a paid promotion
- Scope: **campus-specific** or **nationwide**
- Placement options: home banner, category top, product spotlight, search boost
- Pick specific products to promote
- M-Pesa payment for campaigns
- Impression, click, call tracking

**Subscriptions**
- Free, Basic, and Premium business tiers
- Monthly or yearly billing
- Feature flags per plan

**Boosts**
- Students pay to boost individual listings
- Duration-based: 3, 7, or 14 days
- Placement in marketplace top and home feed

**Advertisements**
- Brand-run banners on home and category pages
- Campus-specific or all campuses
- Impression and click tracking

**Campus broadcasts**
- Paid notification sent to all students on one campus
- Scheduled or immediate

**Sponsored challenges**
- Brands run innovation contests
- Students submit entries
- Winners selected by brand or admin

#### Monetization screens (7)
1. Business Dashboard
2. Create Campaign
3. M-Pesa Payment Flow
4. Boost a Listing
5. Subscription Plans
6. Student view of sponsored promotions
7. Admin Campaign Approval Queue

---

### 5.3 Phase 3 — SCALE (Months 5–10)

**Goal:** Deepen trust, add transactions and loyalty, expand to multiple campuses.

#### What ships

**Offers and counteroffers**
- Buyer makes an offer on a listing
- Seller accepts, counters, or declines
- Offer history preserved
- Accepted offer creates a trade deal

**Trade deals**
- Dual handshake: both buyer and seller confirm handover
- Auto-cancels after inactivity
- Links to escrow and delivery

**Escrow (safe payments)**
- Buyer pays into escrow via M-Pesa
- Funds held until both parties confirm
- Automatic release after timeout
- Platform fee (2–5%)

**Dispute resolution**
- Open dispute from a trade deal
- Admin investigates
- Resolutions: refund buyer, release to seller, split

**Delivery**
- Optional delivery on a trade
- Courier assignment
- Status tracking: requested → accepted → picked up → delivered

**Loyalty and rewards**
- Karma points from completed trades and reviews
- Loyalty points for daily actions
- Redeemable rewards catalog
- Trust tiers unlock features

**Giveaways**
- Brands run giveaways
- Students enter with one tap
- Winner selected automatically
- Winner notification

**Gigs and internships**
- Post a gig, internship, or part-time role
- Student applications with cover letter
- Application status tracking

**Admin and ambassadors**
- Full audit log of admin actions
- Campus ambassador program with commission tracking

#### Scale screens (10)
1. Make an Offer
2. Seller Receives Offer
3. Trade Deal (dual handshake)
4. Escrow Payment Flow
5. Raise a Dispute
6. Delivery Request and Tracking
7. Rewards Catalog
8. Giveaways
9. Gigs and Internships
10. Admin Analytics Dashboard

---

### 5.4 BRIDGING — Cross-Cutting Tables

| Table | Introduced | Used by | Purpose |
|---|---|---|---|
| `reviews`, `review_replies` | Phase 1 | Phases 1–3 | Reviews for listings, services, hostels, brands |
| `reports`, `moderation_actions` | Phase 1 | Phases 1–3 | Unified reporting across all entities |
| `payments` | Phase 1 → Phase 3 | All phases | Central record of every money flow |

---

## 6. UI Design by Phase

### 6.1 Phase 1 — Launch Screens

#### Screen 1: Splash / Onboarding


Your schema is huge, so the answer is: build in vertical slices, not table by table. Don't touch the monetization/escrow/loyalty tables yet. Here's the order I'd follow, using your own phase labels.

Where you are

Auth + campuses is done: campuses, users, otpCodes, sessions, deviceTokens. Next you need the things every feature depends on.

Step 1: Taxonomy (small, quick)

categories

It's referenced by listings, services, businesses and products, so it has to exist first.
Seed it with a script (marketplace: electronics, books, fashion, etc.).
Endpoints: GET /categories?type=marketplace, plus admin CRUD.
Step 2: Marketplace (your core product, build this first)

Build in this order:

listings + listingImages (create, list by campus, detail, edit, soft delete)
savedItems (favorites)
conversations + conversationParticipants + messages (a buyer must be able to contact a seller)
notifications (basic, written from chat and listing events)
offers then tradeDeals (negotiation, then "mark as sold")

A student can post, browse, chat and buy after this. You can launch an MVP here.

Step 3: Trust and safety (before real users arrive)
reviews + reviewReplies
reports + moderationActions
verifications + verificationDocuments
karmaEvents (feeds trustTier and karmaPoints on users)
adminAuditLogs

Without reports and moderation you'll have no way to handle scams on day one.

Step 4: Other campus content (each independent, pick by priority)
Hostels: amenities, hostels, hostelImages, hostelAmenities
Services: serviceProviders, services, serviceImages
Lost & found: lostFoundPosts (easiest, a good warm-up)
Events: events
Gigs: opportunities, opportunityApplications
Step 5: Businesses, then money

Build businesses → businessProducts → businessProductImages first. After that:

payments (M-Pesa STK push + callbacks)
subscriptionPlans + subscriptions
boosts
businessCampaigns + businessCampaignCampuses + businessCampaignProducts
advertisements, campusBroadcasts
Step 6: Later

brands, brandDeals, dealClaims, sponsoredChallenges, challengeEntries, giveaways, loyaltyLedger, rewards, projects (innovation hub), escrowTransactions, disputes, deliveries, campusAmbassadors.

Schema issues to fix first

These will bite you when you start writing queries.

otpCodesRelations is a bad relation. It joins on otpCodes.phone → users.phone, but you never declared it as a foreign key, and usersRelations has no matching otp_phone side. Drizzle will complain or behave oddly. Delete that relation (OTPs usually exist before the user does).
Missing inverse relations that cause runtime errors. Drizzle needs both sides for relationName pairs:
reviewsRelations uses review_writer and review_reviewee, and usersRelations has them. Good.
verificationsRelations uses verification_user, but usersRelations.verifications has no relationName. Add relationName: "verification_user".
moderationActions (moderation_admin) is fine.
usersRelations.businessCampaignsCreated is fine.
usersRelations.listings uses listing_seller, fine.
messages is referenced before it's defined. reports.messageId points at messages, and messages is declared later. This works because of the arrow function () => messages.id, so no change is needed. Just don't remove the arrows.
brands is also referenced before definition in sponsorInterests. Same arrow function makes it safe.
reports has 9 nullable FKs plus targetType. The check constraint helps, but also validate in code that targetType matches whichever column is filled.
reviews unique indexes on nullable columns. In Postgres, NULLs don't collide, so this works as intended. Just know that a review with no listingId isn't constrained by reviews_reviewer_listing_uq.
Denormalized counters (ratingAvg, favoriteCount, karmaPoints, loyaltyPoints). Decide now whether you update them in transactions or recompute. Pick one approach and stick with it.
savedItems.itemId and boosts.targetId are polymorphic with no FK. That's fine, but you must clean up orphans yourself when the target is deleted.
Money fields are integer. This is fine for KES, but the payments table should be the source of truth. Add an idempotency check on providerRef (you already have unique).
Add a deletedAt IS NULL filter habit in every query for tables that have it.
Suggested folder structure
src/
  db/schema.ts
  modules/
    auth/        (done)
    campuses/    (done)
    categories/
    listings/
    chat/
    offers/
    reviews/
    reports/
    ...

Each module gets routes → controller → service → repository.

What to build right now

Categories → Listings (with images) → Saved items → Chat. That's your first real working loop. If you want, I can write the categories seed plus the full listings module (create, list with filters and pagination, detail, update, delete) with Drizzle queries and Zod validation. Which framework are you using (Express, Hono, Fastify, NestJS)?