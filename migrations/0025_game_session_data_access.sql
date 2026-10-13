CREATE TYPE "public"."map_kind" AS ENUM('saved', 'play');--> statement-breakpoint
CREATE TABLE "game_session" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"current_map_id" text
);
--> statement-breakpoint
CREATE TABLE "session_member" (
	"session_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "map_role" NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_member_session_id_user_id_pk" PRIMARY KEY("session_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN "kind" "map_kind" DEFAULT 'saved' NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN "session_id" text;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN "source_map_id" text;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN "session_order" integer;--> statement-breakpoint
ALTER TABLE "game_session" ADD CONSTRAINT "game_session_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_session" ADD CONSTRAINT "game_session_current_map_id_map_id_fk" FOREIGN KEY ("current_map_id") REFERENCES "public"."map"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_member" ADD CONSTRAINT "session_member_session_id_game_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."game_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_member" ADD CONSTRAINT "session_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "game_session_expires_at_idx" ON "game_session" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "game_session_owner_id_idx" ON "game_session" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "game_session_current_map_id_idx" ON "game_session" USING btree ("current_map_id");--> statement-breakpoint
CREATE INDEX "session_member_user_id_idx" ON "session_member" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "map" ADD CONSTRAINT "map_session_id_game_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."game_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map" ADD CONSTRAINT "map_source_map_id_map_id_fk" FOREIGN KEY ("source_map_id") REFERENCES "public"."map"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_session_id_idx" ON "map" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "map_source_map_id_idx" ON "map" USING btree ("source_map_id");--> statement-breakpoint
ALTER TABLE "map" ADD CONSTRAINT "map_session_kind_check" CHECK ((
      "map"."kind" = 'saved' AND "map"."session_id" IS NULL
      AND "map"."source_map_id" IS NULL AND "map"."session_order" IS NULL
    ) OR (
      "map"."kind" = 'play' AND "map"."session_id" IS NOT NULL
      AND "map"."public" = false
    ));