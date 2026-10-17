CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS user_name_trgm_idx ON "user" USING gin (name gin_trgm_ops);
