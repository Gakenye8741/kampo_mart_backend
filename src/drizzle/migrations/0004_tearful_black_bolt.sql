CREATE TYPE "public"."ad_scope" AS ENUM('campus', 'multi_campus', 'national');--> statement-breakpoint
ALTER TABLE "advertisements" ADD COLUMN "scope" "ad_scope" DEFAULT 'campus' NOT NULL;--> statement-breakpoint
ALTER TABLE "advertisements" ADD COLUMN "campus_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL;--> statement-breakpoint
CREATE INDEX "advertisements_scope_status_idx" ON "advertisements" USING btree ("scope","status");--> statement-breakpoint
CREATE INDEX "advertisements_campus_ids_gin_idx" ON "advertisements" USING gin ("campus_ids");--> statement-breakpoint
ALTER TABLE "advertisements" ADD CONSTRAINT "advertisements_multi_campus_check" CHECK ("advertisements"."scope" <> 'multi_campus' OR cardinality("advertisements"."campus_ids") >= 2);