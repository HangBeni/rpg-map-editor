UPDATE "token_instance" SET "visibility" = 'hidden' WHERE "visibility"::text = 'gm_only';--> statement-breakpoint
ALTER TABLE "token_instance" ALTER COLUMN "visibility" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "token_instance" ALTER COLUMN "visibility" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE IF EXISTS "public"."token_visibility";--> statement-breakpoint
CREATE TYPE "public"."token_visibility" AS ENUM('public', 'hidden');--> statement-breakpoint
ALTER TABLE "token_instance" ALTER COLUMN "visibility" SET DATA TYPE "public"."token_visibility" USING "visibility"::"public"."token_visibility";--> statement-breakpoint
ALTER TABLE "token_instance" ALTER COLUMN "visibility" SET DEFAULT 'public'::"public"."token_visibility";
