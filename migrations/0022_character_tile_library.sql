CREATE TABLE "tile_definition" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"character" text NOT NULL,
	"category" text NOT NULL,
	"color" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tile_definition" ADD CONSTRAINT "tile_definition_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tile_definition_created_by_idx" ON "tile_definition" USING btree ("created_by");