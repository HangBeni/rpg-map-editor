ALTER TABLE "note" ADD COLUMN IF NOT EXISTS "visibility_user_ids" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
UPDATE "note"
SET "visibility_user_ids" = COALESCE(
	(SELECT ARRAY_AGG(elem) FROM jsonb_array_elements_text("visibility_rules" -> 'userIds') AS elem),
	'{}'::text[]
)
WHERE jsonb_typeof("visibility_rules" -> 'userIds') = 'array';
