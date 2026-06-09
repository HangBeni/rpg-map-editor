ALTER TABLE "token_instance" DROP CONSTRAINT "token_instance_owner_id_user_id_fk";
--> statement-breakpoint
DROP INDEX "map_chunk_map_id_idx";--> statement-breakpoint
DROP INDEX "token_template_created_by_idx";--> statement-breakpoint
DROP INDEX "token_instance_map_id_idx";--> statement-breakpoint
ALTER TABLE "token_instance" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "token_template" ADD COLUMN "modified_by" text;--> statement-breakpoint
ALTER TABLE "token_instance" ADD COLUMN "modified_by" text;--> statement-breakpoint
ALTER TABLE "token_template" ADD CONSTRAINT "token_template_modified_by_user_id_fk" FOREIGN KEY ("modified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_modified_by_user_id_fk" FOREIGN KEY ("modified_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_instance" ADD CONSTRAINT "token_instance_owner_id_user_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;