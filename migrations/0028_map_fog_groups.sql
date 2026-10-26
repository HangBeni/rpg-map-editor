CREATE TABLE IF NOT EXISTS "map_fog_group" (
	"id" text PRIMARY KEY NOT NULL,
	"map_id" text NOT NULL,
	"name" text NOT NULL,
	"tiles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"revealed" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map_fog_group"'::regclass
      AND conname = 'map_fog_group_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "map_fog_group" ADD CONSTRAINT "map_fog_group_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_fog_group_map_id_idx" ON "map_fog_group" USING btree ("map_id");
--> statement-breakpoint
DROP TABLE IF EXISTS "map_fog_chunk";--> statement-breakpoint
DROP TYPE IF EXISTS "public"."fog_state";
