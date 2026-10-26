DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'map_kind'
  ) THEN
    CREATE TYPE "public"."map_kind" AS ENUM('saved', 'play');
  END IF;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "game_session" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"current_map_id" text
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "session_member" (
	"session_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "map_role" NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_member_session_id_user_id_pk" PRIMARY KEY("session_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "kind" "map_kind" DEFAULT 'saved' NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "session_id" text;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "source_map_id" text;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "session_order" integer;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."game_session"'::regclass
      AND conname = 'game_session_owner_id_user_id_fk'
  ) THEN
    ALTER TABLE "game_session" ADD CONSTRAINT "game_session_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."game_session"'::regclass
      AND conname = 'game_session_current_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "game_session" ADD CONSTRAINT "game_session_current_map_id_map_id_fk" FOREIGN KEY ("current_map_id") REFERENCES "public"."map"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."session_member"'::regclass
      AND conname = 'session_member_session_id_game_session_id_fk'
  ) THEN
    ALTER TABLE "session_member" ADD CONSTRAINT "session_member_session_id_game_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."game_session"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."session_member"'::regclass
      AND conname = 'session_member_user_id_user_id_fk'
  ) THEN
    ALTER TABLE "session_member" ADD CONSTRAINT "session_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_session_expires_at_idx" ON "game_session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_session_owner_id_idx" ON "game_session" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "game_session_current_map_id_idx" ON "game_session" USING btree ("current_map_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_member_user_id_idx" ON "session_member" USING btree ("user_id");--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map"'::regclass
      AND conname = 'map_session_id_game_session_id_fk'
  ) THEN
    ALTER TABLE "map" ADD CONSTRAINT "map_session_id_game_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."game_session"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map"'::regclass
      AND conname = 'map_source_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "map" ADD CONSTRAINT "map_source_map_id_map_id_fk" FOREIGN KEY ("source_map_id") REFERENCES "public"."map"("id") ON DELETE no action ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_session_id_idx" ON "map" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_source_map_id_idx" ON "map" USING btree ("source_map_id");--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map"'::regclass
      AND conname = 'map_session_kind_check'
  ) THEN
    ALTER TABLE "map" ADD CONSTRAINT "map_session_kind_check" CHECK ((
      "map"."kind" = 'saved' AND "map"."session_id" IS NULL
      AND "map"."source_map_id" IS NULL AND "map"."session_order" IS NULL
    ) OR (
      "map"."kind" = 'play' AND "map"."session_id" IS NOT NULL
      AND "map"."public" = false
    ));
  END IF;
END $$;