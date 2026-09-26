CREATE TABLE "map_view" (
	"map_id" text NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "map_view_map_id_user_id_pk" PRIMARY KEY("map_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "map_view" ADD CONSTRAINT "map_view_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_view" ADD CONSTRAINT "map_view_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;