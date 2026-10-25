DROP TABLE IF EXISTS "permissions" CASCADE;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "permissions" jsonb DEFAULT '{"showTodo":false}'::jsonb NOT NULL;