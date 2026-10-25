ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "background_asset_id" text;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map"'::regclass
      AND conname = 'map_background_asset_id_asset_id_fk'
  ) THEN
    ALTER TABLE "map" ADD CONSTRAINT "map_background_asset_id_asset_id_fk" FOREIGN KEY ("background_asset_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;
  END IF;
END $$;