DROP INDEX IF EXISTS "account_provider_account_uk";--> statement-breakpoint
DROP INDEX IF EXISTS "account_user_provider_uk";--> statement-breakpoint
DROP INDEX IF EXISTS "account_access_exp_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "account_refresh_exp_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "session_token_uk";--> statement-breakpoint
DROP INDEX IF EXISTS "session_user_id_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "session_expires_at_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "sso_provider_provider_id_uk";--> statement-breakpoint
DROP INDEX IF EXISTS "user_email_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "user_name_idx";--> statement-breakpoint
DROP INDEX IF EXISTS "verification_expires_at_idx";--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "email_verified" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "banned" SET DEFAULT false;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."session"'::regclass
      AND conname = 'session_token_unique'
  ) THEN
    ALTER TABLE "session" ADD CONSTRAINT "session_token_unique" UNIQUE("token");
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."sso_provider"'::regclass
      AND conname = 'sso_provider_provider_id_unique'
  ) THEN
    ALTER TABLE "sso_provider" ADD CONSTRAINT "sso_provider_provider_id_unique" UNIQUE("provider_id");
  END IF;
END $$;--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public."user"'::regclass
      AND conname = 'user_email_unique'
  ) THEN
    ALTER TABLE "user" ADD CONSTRAINT "user_email_unique" UNIQUE("email");
  END IF;
END $$;