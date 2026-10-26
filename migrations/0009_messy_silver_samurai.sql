ALTER TABLE "asset" ALTER COLUMN "type" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "asset" ALTER COLUMN "type" SET DATA TYPE "public"."asset_type" USING "type"::text::"public"."asset_type";--> statement-breakpoint
ALTER TABLE "asset" ALTER COLUMN "type" SET DEFAULT 'link';--> statement-breakpoint
ALTER TABLE "asset" DROP COLUMN IF EXISTS "size_bytes";