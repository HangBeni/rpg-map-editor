ALTER TABLE "token_instance" DROP CONSTRAINT IF EXISTS "token_instance_owner_id_user_id_fk";
--> statement-breakpoint
DROP INDEX IF EXISTS "map_chunk_map_id_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "token_template_created_by_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "token_instance_map_id_idx";--> statement-breakpoint
ALTER TABLE "token_instance" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "token_template" ADD COLUMN IF NOT EXISTS "modified_by" text;--> statement-breakpoint
ALTER TABLE "token_instance" ADD COLUMN IF NOT EXISTS "modified_by" text;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."token_template"'::regclass
      AND conname = 'token_template_modified_by_user_id_fk'
  ) THEN
    ALTER TABLE "token_template" ADD CONSTRAINT "token_template_modified_by_user_id_fk" FOREIGN KEY ("modified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."token_instance"'::regclass
      AND conname = 'token_instance_modified_by_user_id_fk'
  ) THEN
    ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_modified_by_user_id_fk" FOREIGN KEY ("modified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;