CREATE TYPE "public"."token_template_role" AS ENUM('owner', 'editor', 'viewer');--> statement-breakpoint
CREATE TABLE "token_template_member" (
	"template_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" "token_template_role" DEFAULT 'viewer' NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "token_template_member_template_id_user_id_pk" PRIMARY KEY("template_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "token_template_member" ADD CONSTRAINT "token_template_member_template_id_token_template_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."token_template"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "token_template_member" ADD CONSTRAINT "token_template_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "token_template_member_user_id_idx" ON "token_template_member" USING btree ("user_id");