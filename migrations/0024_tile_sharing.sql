CREATE TABLE "tile_share" (
	"tile_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "tile_share_tile_id_user_id_pk" PRIMARY KEY("tile_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "tile_share" ADD CONSTRAINT "tile_share_tile_id_tile_definition_id_fk" FOREIGN KEY ("tile_id") REFERENCES "public"."tile_definition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tile_share" ADD CONSTRAINT "tile_share_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tile_share_user_id_idx" ON "tile_share" USING btree ("user_id");