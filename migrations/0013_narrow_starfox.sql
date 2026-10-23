CREATE TABLE IF NOT EXISTS "map_presence" (
	"map_id" text NOT NULL,
	"user_id" text NOT NULL,
	"connection_id" uuid NOT NULL,
	"username" text NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "map_presence_map_id_user_id_connection_id_pk" PRIMARY KEY("map_id","user_id","connection_id")
);
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map_presence"'::regclass
      AND conname = 'map_presence_map_id_map_id_fk'
  ) THEN
    ALTER TABLE "map_presence" ADD CONSTRAINT "map_presence_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."map_presence"'::regclass
      AND conname = 'map_presence_user_id_user_id_fk'
  ) THEN
    ALTER TABLE "map_presence" ADD CONSTRAINT "map_presence_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
  END IF;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "map_presence_map_last_seen_idx" ON "map_presence" USING btree ("map_id","last_seen_at");