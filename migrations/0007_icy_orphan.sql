ALTER TABLE "map_event_log" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "map_event_log" CASCADE;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "username" varchar(255);--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "display_username" text;--> statement-breakpoint
ALTER TABLE "map" DROP COLUMN "metadata";--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_username_unique" UNIQUE("username");