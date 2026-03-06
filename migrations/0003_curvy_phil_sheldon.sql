CREATE TYPE "public"."asset_type" AS ENUM('image', 'audio', 'video', 'link');--> statement-breakpoint
CREATE TYPE "public"."fog_state" AS ENUM('visible', 'hidden', 'explored');--> statement-breakpoint
CREATE TYPE "public"."map_role" AS ENUM('owner', 'gm', 'player', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."note_visibility" AS ENUM('gm_only', 'players', 'custom');--> statement-breakpoint
CREATE TYPE "public"."token_visibility" AS ENUM('public', 'hidden', 'gm_only');--> statement-breakpoint
CREATE TABLE "map" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"chunk_size" integer NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_member" (
	"map_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "map_role" DEFAULT 'player' NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "map_member_map_id_user_id_pk" PRIMARY KEY("map_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "map_chunk" (
	"map_id" text NOT NULL,
	"chunk_x" integer NOT NULL,
	"chunk_y" integer NOT NULL,
	"layer" text NOT NULL,
	"tiles" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "map_chunk_map_id_chunk_x_chunk_y_layer_pk" PRIMARY KEY("map_id","chunk_x","chunk_y","layer")
);
--> statement-breakpoint
CREATE TABLE "map_fog_chunk" (
	"map_id" text NOT NULL,
	"chunk_x" integer NOT NULL,
	"chunk_y" integer NOT NULL,
	"state" "fog_state" DEFAULT 'hidden' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "map_fog_chunk_map_id_chunk_x_chunk_y_pk" PRIMARY KEY("map_id","chunk_x","chunk_y")
);
--> statement-breakpoint
CREATE TABLE "asset" (
	"id" text PRIMARY KEY NOT NULL,
	"type" "asset_type"[] DEFAULT '{}' NOT NULL,
	"url" text NOT NULL,
	"mime_type" text,
	"size_bytes" integer,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "token_template" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"icon_asset_id" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "token_instance" (
	"id" text PRIMARY KEY NOT NULL,
	"map_id" text NOT NULL,
	"template_id" text NOT NULL,
	"name_override" text,
	"pos_x" integer DEFAULT 0 NOT NULL,
	"pos_y" integer DEFAULT 0 NOT NULL,
	"rotation" integer DEFAULT 0 NOT NULL,
	"visibility" "token_visibility" DEFAULT 'public' NOT NULL,
	"owner_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "note" (
	"id" text PRIMARY KEY NOT NULL,
	"map_id" text NOT NULL,
	"owner_id" text NOT NULL,
	"visibility" "note_visibility" DEFAULT 'gm_only' NOT NULL,
	"visibility_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"pos_x" integer DEFAULT 0 NOT NULL,
	"pos_y" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "map_event_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"map_id" text NOT NULL,
	"event_type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "map" ADD CONSTRAINT "map_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_member" ADD CONSTRAINT "map_member_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_member" ADD CONSTRAINT "map_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_chunk" ADD CONSTRAINT "map_chunk_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_fog_chunk" ADD CONSTRAINT "map_fog_chunk_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset" ADD CONSTRAINT "asset_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_template" ADD CONSTRAINT "token_template_icon_asset_id_asset_id_fk" FOREIGN KEY ("icon_asset_id") REFERENCES "public"."asset"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_template" ADD CONSTRAINT "token_template_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_template_id_token_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."token_template"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note" ADD CONSTRAINT "note_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "map_event_log" ADD CONSTRAINT "map_event_log_map_id_map_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."map"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "map_owner_id_idx" ON "map" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "map_member_user_id_idx" ON "map_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "map_chunk_map_id_idx" ON "map_chunk" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "map_fog_chunk_map_id_idx" ON "map_fog_chunk" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "asset_created_by_idx" ON "asset" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "token_template_created_by_idx" ON "token_template" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "token_instance_map_id_idx" ON "token_instance" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "token_instance_map_pos_idx" ON "token_instance" USING btree ("map_id","pos_x","pos_y");--> statement-breakpoint
CREATE INDEX "note_map_id_idx" ON "note" USING btree ("map_id");--> statement-breakpoint
CREATE INDEX "map_event_log_map_id_idx" ON "map_event_log" USING btree ("map_id");