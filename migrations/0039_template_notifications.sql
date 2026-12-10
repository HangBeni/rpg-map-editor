CREATE OR REPLACE FUNCTION public.notify_token_template_change() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN
    RETURN NULL;
  END IF;
  PERFORM public.notify_collection_change('tokenTemplateList');
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.token_template
FOR EACH ROW EXECUTE FUNCTION public.notify_token_template_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.token_template_member
FOR EACH ROW EXECUTE FUNCTION public.notify_token_template_change();
