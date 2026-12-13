CREATE TYPE "public"."suggestion_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "suggestion_status" "suggestion_status" DEFAULT 'approved' NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "suggested_by" uuid;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "suggestion_note" text;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "suggestion_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_suggested_by_users_id_fk" FOREIGN KEY ("suggested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "categories_suggestion_status_idx" ON "categories" USING btree ("suggestion_status");--> statement-breakpoint
CREATE INDEX "categories_suggested_by_idx" ON "categories" USING btree ("suggested_by");