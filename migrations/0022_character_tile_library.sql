CREATE TABLE IF NOT EXISTS "tile_definition" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"character" text,
	"asset_id" text,
	"width" integer DEFAULT 1 NOT NULL,
	"height" integer DEFAULT 1 NOT NULL,
	"complex_layout" jsonb,
	"category" text NOT NULL,
	"color" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."tile_definition"'::regclass
      AND conname = 'tile_definition_created_by_user_id_fk'
  ) THEN
    ALTER TABLE "tile_definition" ADD CONSTRAINT "tile_definition_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."tile_definition"'::regclass
      AND conname = 'tile_definition_asset_id_asset_id_fk'
  ) THEN
    ALTER TABLE "tile_definition" ADD CONSTRAINT "tile_definition_asset_id_asset_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "tile_definition_created_by_idx" ON "tile_definition" USING btree ("created_by");
