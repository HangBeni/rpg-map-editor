CREATE TABLE IF NOT EXISTS "map_build_plan" (
	"map_id" text PRIMARY KEY NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"scale" double precision,
	"regions" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "token_template" ALTER COLUMN "metadata" SET DEFAULT '{"type":"character","iconPreset":"swords","gridSize":1,"inventory":[],"abilities":[],"customGroups":[],"extras":{"notes":"","tags":[]}}'::jsonb;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map_build_plan"'::regclass
      AND conname = 'map_build_plan_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "map_build_plan" ADD CONSTRAINT "map_build_plan_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
-- gm_helper_note: add multi-image support
ALTER TABLE "gm_helper_note" ADD COLUMN IF NOT EXISTS "image_asset_ids" text[] NOT NULL DEFAULT '{}'::text[];

-- Backfill: image notes that have a single asset_id get it in image_asset_ids
UPDATE "gm_helper_note"
SET "image_asset_ids" = ARRAY["asset_id"]
WHERE "kind" = 'image' AND "asset_id" IS NOT NULL;

-- Drop old content check and add new one
ALTER TABLE "gm_helper_note" DROP CONSTRAINT IF EXISTS "gm_helper_note_content_check";
ALTER TABLE "gm_helper_note" ADD CONSTRAINT "gm_helper_note_content_check" CHECK (
  ("kind" = 'text' AND "text_body" IS NOT NULL AND "asset_id" IS NULL AND "alt_text" IS NULL AND "image_asset_ids" = '{}'::text[])
  OR ("kind" = 'image' AND "text_body" IS NULL AND "asset_id" IS NULL AND cardinality("image_asset_ids") > 0)
  OR ("kind" = 'audio' AND "text_body" IS NULL AND "asset_id" IS NOT NULL AND "alt_text" IS NULL AND "image_asset_ids" = '{}'::text[])
);
--> statement-breakpoint
-- gm_session_cue: add multi-image support
ALTER TABLE "gm_session_cue" ADD COLUMN IF NOT EXISTS "image_asset_ids" text[] NOT NULL DEFAULT '{}'::text[];
ALTER TABLE "gm_session_cue" ADD COLUMN IF NOT EXISTS "image_index" integer NOT NULL DEFAULT 0;

-- Backfill: image cues that have a single asset_id get it in image_asset_ids
UPDATE "gm_session_cue"
SET "image_asset_ids" = ARRAY["asset_id"]
WHERE "kind" = 'image' AND "asset_id" IS NOT NULL;

-- Drop old content check and add new one
ALTER TABLE "gm_session_cue" DROP CONSTRAINT IF EXISTS "gm_session_cue_content_check";
ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_content_check" CHECK (
  ("kind" = 'text' AND "text_body" IS NOT NULL AND "asset_id" IS NULL AND "image_asset_ids" = '{}'::text[])
  OR ("kind" = 'image' AND "asset_id" IS NULL AND "text_body" IS NULL AND cardinality("image_asset_ids") > 0)
  OR ("kind" = 'audio' AND "asset_id" IS NOT NULL AND "text_body" IS NULL AND "image_asset_ids" = '{}'::text[])
  OR ("kind" = 'cleared' AND "text_body" IS NULL AND "asset_id" IS NULL AND "image_asset_ids" = '{}'::text[])
);
--> statement-breakpoint
-- Add image_index >= 0 to status check
ALTER TABLE "gm_session_cue" DROP CONSTRAINT IF EXISTS "gm_session_cue_status_check";
ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_status_check" CHECK (
  ("status" = 'playing' AND "position_ms" >= 0 AND "image_index" >= 0)
  OR ("status" = 'paused' AND "position_ms" >= 0 AND "image_index" >= 0)
  OR ("status" = 'cleared' AND "position_ms" = 0 AND "image_index" = 0)
);
