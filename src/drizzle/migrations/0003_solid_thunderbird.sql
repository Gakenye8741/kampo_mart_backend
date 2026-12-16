ALTER TABLE "reviews" DROP CONSTRAINT "reviews_one_target";--> statement-breakpoint
ALTER TABLE "business_products" ADD COLUMN "rating_avg" numeric(3, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "business_products" ADD COLUMN "rating_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "business_id" uuid;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN "product_id" uuid;--> statement-breakpoint
ALTER TABLE "verifications" ADD COLUMN "business_id" uuid;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_product_id_business_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."business_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reviews_business_idx" ON "reviews" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "reviews_product_idx" ON "reviews" USING btree ("product_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_reviewer_business_uq" ON "reviews" USING btree ("reviewer_id","business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "reviews_reviewer_product_uq" ON "reviews" USING btree ("reviewer_id","product_id");--> statement-breakpoint
CREATE INDEX "verifications_business_idx" ON "verifications" USING btree ("business_id");--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_one_target" CHECK (num_nonnulls(listing_id, service_id, hostel_id, brand_id, business_id, product_id) <= 1);