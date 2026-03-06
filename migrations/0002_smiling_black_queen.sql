DROP INDEX "account_provider_account_uk";--> statement-breakpoint
DROP INDEX "account_user_provider_uk";--> statement-breakpoint
DROP INDEX "account_access_exp_idx";--> statement-breakpoint
DROP INDEX "account_refresh_exp_idx";--> statement-breakpoint
DROP INDEX "session_token_uk";--> statement-breakpoint
DROP INDEX "session_user_id_idx";--> statement-breakpoint
DROP INDEX "session_expires_at_idx";--> statement-breakpoint
DROP INDEX "sso_provider_provider_id_uk";--> statement-breakpoint
DROP INDEX "user_email_idx";--> statement-breakpoint
DROP INDEX "user_name_idx";--> statement-breakpoint
DROP INDEX "verification_expires_at_idx";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "email_verified" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "banned" SET DEFAULT false;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_token_unique" UNIQUE("token");--> statement-breakpoint
ALTER TABLE "sso_provider" ADD CONSTRAINT "sso_provider_provider_id_unique" UNIQUE("provider_id");--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_email_unique" UNIQUE("email");