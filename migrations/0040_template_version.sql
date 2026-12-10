ALTER TABLE "token_template" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.bump_token_template_version() RETURNS trigger AS $$
BEGIN
  NEW.version := OLD.version + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE TRIGGER token_template_version
BEFORE UPDATE ON public.token_template
FOR EACH ROW EXECUTE FUNCTION public.bump_token_template_version();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.notify_token_template_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN
    RETURN NULL;
  END IF;
  PERFORM public.notify_collection_change('tokenTemplateList');
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
