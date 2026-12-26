ALTER TABLE "carts" ADD COLUMN "extra_allergens" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "carts" ADD COLUMN "max_total" integer;