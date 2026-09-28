-- Safe for databases that applied any subset of the original 0022-0025
-- migrations, as well as new databases that use the squashed 0022.
ALTER TABLE "tile_definition" ALTER COLUMN "character" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "tile_definition" ADD COLUMN IF NOT EXISTS "asset_id" text;--> statement-breakpoint
ALTER TABLE "tile_definition" ADD COLUMN IF NOT EXISTS "width" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "tile_definition" ADD COLUMN IF NOT EXISTS "height" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "tile_definition" ADD COLUMN IF NOT EXISTS "complex_layout" jsonb;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'tile_definition'::regclass
      AND conname = 'tile_definition_asset_id_asset_id_fk'
  ) THEN
    ALTER TABLE "tile_definition"
      ADD CONSTRAINT "tile_definition_asset_id_asset_id_fk"
      FOREIGN KEY ("asset_id") REFERENCES "public"."asset"("id")
      ON DELETE set null ON UPDATE no action;
  END IF;
END $$;
