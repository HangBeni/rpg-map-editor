ALTER TYPE "public"."asset_type" ADD VALUE 'model' BEFORE 'link';--> statement-breakpoint
ALTER TYPE "public"."asset_type" ADD VALUE 'text';--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "width" double precision;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "depth" double precision;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "height" double precision;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "fills_x" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN "fills_y" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "map_build_plan" ADD COLUMN "pieces" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "asset" ADD COLUMN IF NOT EXISTS "name" text;