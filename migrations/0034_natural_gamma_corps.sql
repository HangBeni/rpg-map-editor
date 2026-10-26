ALTER TABLE "gm_helper_note" DROP CONSTRAINT IF EXISTS "gm_helper_note_content_check";--> statement-breakpoint
ALTER TABLE "gm_session_cue" DROP CONSTRAINT IF EXISTS "gm_session_cue_content_check";--> statement-breakpoint
ALTER TABLE "gm_session_cue" DROP CONSTRAINT IF EXISTS "gm_session_cue_status_check";--> statement-breakpoint
ALTER TABLE "gm_helper_note" ADD COLUMN IF NOT EXISTS "image_asset_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "gm_session_cue" ADD COLUMN IF NOT EXISTS "image_asset_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "gm_session_cue" ADD COLUMN IF NOT EXISTS "image_index" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user" DROP COLUMN IF EXISTS "role";--> statement-breakpoint
ALTER TABLE "gm_helper_note" ADD CONSTRAINT "gm_helper_note_content_check" CHECK ((
        ("gm_helper_note"."kind" = 'text' AND "gm_helper_note"."text_body" IS NOT NULL AND "gm_helper_note"."asset_id" IS NULL AND "gm_helper_note"."alt_text" IS NULL AND "gm_helper_note"."image_asset_ids" = ARRAY[]::text[])
        OR ("gm_helper_note"."kind" = 'image' AND "gm_helper_note"."text_body" IS NULL AND "gm_helper_note"."asset_id" IS NULL AND cardinality("gm_helper_note"."image_asset_ids") > 0)
        OR ("gm_helper_note"."kind" = 'audio' AND "gm_helper_note"."text_body" IS NULL AND "gm_helper_note"."asset_id" IS NOT NULL AND "gm_helper_note"."alt_text" IS NULL AND "gm_helper_note"."image_asset_ids" = ARRAY[]::text[])
      ));--> statement-breakpoint
ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_content_check" CHECK ((
        ("gm_session_cue"."slot" = 'visual' AND "gm_session_cue"."kind" IN ('text', 'image', 'cleared') AND
          (("gm_session_cue"."kind" = 'text' AND "gm_session_cue"."text_body" IS NOT NULL AND "gm_session_cue"."asset_id" IS NULL AND "gm_session_cue"."image_asset_ids" = ARRAY[]::text[]) OR
           ("gm_session_cue"."kind" = 'image' AND "gm_session_cue"."asset_id" IS NULL AND "gm_session_cue"."text_body" IS NULL AND cardinality("gm_session_cue"."image_asset_ids") > 0) OR
           ("gm_session_cue"."kind" = 'cleared' AND "gm_session_cue"."text_body" IS NULL AND "gm_session_cue"."asset_id" IS NULL AND "gm_session_cue"."image_asset_ids" = ARRAY[]::text[])))
        OR ("gm_session_cue"."slot" = 'audio' AND "gm_session_cue"."kind" IN ('audio', 'cleared') AND
          (("gm_session_cue"."kind" = 'audio' AND "gm_session_cue"."asset_id" IS NOT NULL AND "gm_session_cue"."text_body" IS NULL AND "gm_session_cue"."image_asset_ids" = ARRAY[]::text[]) OR
           ("gm_session_cue"."kind" = 'cleared' AND "gm_session_cue"."text_body" IS NULL AND "gm_session_cue"."asset_id" IS NULL AND "gm_session_cue"."image_asset_ids" = ARRAY[]::text[])))
      ));--> statement-breakpoint
ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_status_check" CHECK ("gm_session_cue"."status" IN ('waiting', 'playing', 'paused', 'cleared') AND "gm_session_cue"."position_ms" >= 0 AND "gm_session_cue"."image_index" >= 0 AND "gm_session_cue"."revision" > 0);
