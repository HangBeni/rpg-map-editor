DROP TABLE "permissions" CASCADE;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "permissions" jsonb DEFAULT '{"showTodo":false}'::jsonb NOT NULL;