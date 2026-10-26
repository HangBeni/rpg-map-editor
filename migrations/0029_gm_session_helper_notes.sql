CREATE TABLE IF NOT EXISTS "gm_helper_note" (
	"id" text PRIMARY KEY NOT NULL,
	"map_id" text NOT NULL,
	"created_by" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"kind" text NOT NULL,
	"text_body" text,
	"asset_id" text,
	"alt_text" text,
	"pos_x" integer NOT NULL,
	"pos_y" integer NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "gm_helper_note_kind_check" CHECK ("gm_helper_note"."kind" IN ('text', 'image', 'audio')),
	CONSTRAINT "gm_helper_note_revision_check" CHECK ("gm_helper_note"."revision" > 0),
	CONSTRAINT "gm_helper_note_content_check" CHECK ((
        ("gm_helper_note"."kind" = 'text' AND "gm_helper_note"."text_body" IS NOT NULL AND "gm_helper_note"."asset_id" IS NULL AND "gm_helper_note"."alt_text" IS NULL)
        OR ("gm_helper_note"."kind" = 'image' AND "gm_helper_note"."text_body" IS NULL AND "gm_helper_note"."asset_id" IS NOT NULL)
        OR ("gm_helper_note"."kind" = 'audio' AND "gm_helper_note"."text_body" IS NULL AND "gm_helper_note"."asset_id" IS NOT NULL AND "gm_helper_note"."alt_text" IS NULL)
      ))
);

--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "gm_session_cue" (
	"id" text PRIMARY KEY NOT NULL,
	"session_id" text NOT NULL,
	"map_id" text NOT NULL,
	"slot" text NOT NULL,
	"kind" text NOT NULL,
	"helper_note_id" text,
	"text_body" text,
	"asset_id" text,
	"alt_text" text,
	"status" text DEFAULT 'playing' NOT NULL,
	"position_ms" integer DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gm_session_cue_slot_check" CHECK ("gm_session_cue"."slot" IN ('visual', 'audio')),
	CONSTRAINT "gm_session_cue_content_check" CHECK ((
        ("gm_session_cue"."slot" = 'visual' AND "gm_session_cue"."kind" IN ('text', 'image', 'cleared') AND
          (("gm_session_cue"."kind" = 'text' AND "gm_session_cue"."text_body" IS NOT NULL AND "gm_session_cue"."asset_id" IS NULL) OR
           ("gm_session_cue"."kind" = 'image' AND "gm_session_cue"."asset_id" IS NOT NULL AND "gm_session_cue"."text_body" IS NULL) OR
           ("gm_session_cue"."kind" = 'cleared' AND "gm_session_cue"."text_body" IS NULL AND "gm_session_cue"."asset_id" IS NULL)))
        OR ("gm_session_cue"."slot" = 'audio' AND "gm_session_cue"."kind" IN ('audio', 'cleared') AND
          (("gm_session_cue"."kind" = 'audio' AND "gm_session_cue"."asset_id" IS NOT NULL AND "gm_session_cue"."text_body" IS NULL) OR
           ("gm_session_cue"."kind" = 'cleared' AND "gm_session_cue"."text_body" IS NULL AND "gm_session_cue"."asset_id" IS NULL)))
      )),
	CONSTRAINT "gm_session_cue_status_check" CHECK ("gm_session_cue"."status" IN ('playing', 'paused', 'cleared') AND "gm_session_cue"."position_ms" >= 0 AND "gm_session_cue"."revision" > 0)
);

--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_helper_note"'::regclass
      AND conname = 'gm_helper_note_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "gm_helper_note" ADD CONSTRAINT "gm_helper_note_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_helper_note"'::regclass
      AND conname = 'gm_helper_note_created_by_user_id_fk'
  ) THEN
    ALTER TABLE "gm_helper_note" ADD CONSTRAINT "gm_helper_note_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_helper_note"'::regclass
      AND conname = 'gm_helper_note_asset_id_asset_id_fk'
  ) THEN
    ALTER TABLE "gm_helper_note" ADD CONSTRAINT "gm_helper_note_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE restrict ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_session_cue"'::regclass
      AND conname = 'gm_session_cue_session_id_game_session_id_fk'
  ) THEN
    ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_session_id_game_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."game_session"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_session_cue"'::regclass
      AND conname = 'gm_session_cue_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_session_cue"'::regclass
      AND conname = 'gm_session_cue_helper_note_id_gm_helper_note_id_fk'
  ) THEN
    ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_helper_note_id_gm_helper_note_id_fk" FOREIGN KEY ("helper_note_id") REFERENCES "public"."gm_helper_note"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."gm_session_cue"'::regclass
      AND conname = 'gm_session_cue_asset_id_asset_id_fk'
  ) THEN
    ALTER TABLE "gm_session_cue" ADD CONSTRAINT "gm_session_cue_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE restrict ON UPDATE no action;
  END IF;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gm_helper_note_map_id_idx" ON "gm_helper_note" USING btree ("map_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "gm_session_cue_map_idx" ON "gm_session_cue" USING btree ("map_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "gm_session_cue_session_slot_idx" ON "gm_session_cue" USING btree ("session_id","slot");
