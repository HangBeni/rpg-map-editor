ALTER TABLE IF EXISTS "map_event_log" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE IF EXISTS "map_event_log" CASCADE;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "username" varchar(255);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "display_username" text;--> statement-breakpoint
ALTER TABLE "map" DROP COLUMN IF EXISTS "metadata";--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."user"'::regclass
      AND conname = 'user_username_unique'
  ) THEN
    ALTER TABLE "user" ADD CONSTRAINT "user_username_unique" UNIQUE("username");
  END IF;
END $$;