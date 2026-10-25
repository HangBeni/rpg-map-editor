ALTER TABLE "token_template" DROP CONSTRAINT IF EXISTS "token_template_created_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "token_template" ALTER COLUMN "created_by" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "token_template" ADD COLUMN IF NOT EXISTS "public" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "token_template" ADD CONSTRAINT "token_template_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;