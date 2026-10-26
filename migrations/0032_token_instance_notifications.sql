-- Notifications carry invalidation hints only; clients refetch authorized data.
-- PostgreSQL delivers them at commit and coalesces identical hints per transaction.
CREATE OR REPLACE FUNCTION public.notify_collection_change(channel text, row_key text DEFAULT NULL)
RETURNS void AS $$
  SELECT pg_notify('collection_changed', jsonb_strip_nulls(
    jsonb_build_object('channel', channel, 'key', row_key)
  )::text);
$$ LANGUAGE sql;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.notify_session_collection_change(target_session_id text, refresh_maps boolean DEFAULT true)
RETURNS void AS $$
DECLARE
  target_map_id text;
BEGIN
  PERFORM public.notify_collection_change('session:discovery');
  IF refresh_maps THEN
    FOR target_map_id IN SELECT id FROM public.map WHERE session_id = target_session_id LOOP
      PERFORM public.notify_collection_change('map:' || target_map_id || ':details');
      PERFORM public.notify_collection_change('map:' || target_map_id || ':tokens');
      PERFORM public.notify_collection_change('map:' || target_map_id || ':notes');
      PERFORM public.notify_collection_change('map:' || target_map_id || ':gmPresentation');
    END LOOP;
  END IF;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.notify_token_instance_change() RETURNS trigger AS $$
DECLARE
  refresh_details boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'INSERT' OR TG_OP = 'DELETE' THEN
    PERFORM public.notify_collection_change('map:' ||
      CASE WHEN TG_OP = 'DELETE' THEN OLD.map_id ELSE NEW.map_id END || ':tokenReferences');
  ELSIF OLD.map_id IS DISTINCT FROM NEW.map_id
    OR OLD.template_id IS DISTINCT FROM NEW.template_id
    OR OLD.visibility IS DISTINCT FROM NEW.visibility
    OR ((OLD.pos_x IS DISTINCT FROM NEW.pos_x
      OR OLD.pos_y IS DISTINCT FROM NEW.pos_y
      OR (OLD.metadata->'gridSize') IS DISTINCT FROM (NEW.metadata->'gridSize'))
      AND EXISTS (SELECT 1 FROM public.map_fog_group WHERE map_id = NEW.map_id AND revealed = false)) THEN
    PERFORM public.notify_collection_change('map:' || NEW.map_id || ':tokenReferences');
    IF OLD.map_id IS DISTINCT FROM NEW.map_id THEN
      PERFORM public.notify_collection_change('map:' || OLD.map_id || ':tokenReferences');
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN
    PERFORM public.notify_collection_change('map:' || OLD.map_id || ':tokens', OLD.id);
    PERFORM public.notify_collection_change('map:' || OLD.map_id || ':details');
    RETURN NULL;
  END IF;

  refresh_details := true;
  IF TG_OP = 'UPDATE' THEN
    refresh_details := OLD.map_id IS DISTINCT FROM NEW.map_id
      OR OLD.pos_x IS DISTINCT FROM NEW.pos_x
      OR OLD.pos_y IS DISTINCT FROM NEW.pos_y
      OR (OLD.metadata->'gridSize') IS DISTINCT FROM (NEW.metadata->'gridSize');
    IF OLD.map_id IS DISTINCT FROM NEW.map_id OR OLD.id IS DISTINCT FROM NEW.id THEN
      PERFORM public.notify_collection_change('map:' || OLD.map_id || ':tokens', OLD.id);
      PERFORM public.notify_collection_change('map:' || OLD.map_id || ':details');
    END IF;
  END IF;

  PERFORM public.notify_collection_change('map:' || NEW.map_id || ':tokens', NEW.id);
  IF refresh_details THEN
    PERFORM public.notify_collection_change('map:' || NEW.map_id || ':details');
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE TRIGGER token_instance_changed
AFTER INSERT OR UPDATE OR DELETE ON "public"."token_instance"
FOR EACH ROW EXECUTE FUNCTION "public"."notify_token_instance_change"();
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.notify_persisted_collection_change() RETURNS trigger AS $$
DECLARE
  old_row jsonb := to_jsonb(OLD);
  new_row jsonb := to_jsonb(NEW);
  scope jsonb;
  target_map_id text;
  target_session_id text;
  refresh_maps boolean := true;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD IS NOT DISTINCT FROM NEW THEN
    RETURN NULL;
  END IF;

  CASE TG_TABLE_NAME
    WHEN 'tile_definition', 'tile_share' THEN
      PERFORM public.notify_collection_change('tileLibrary');
      RETURN NULL;
    WHEN 'token_template' THEN
      PERFORM public.notify_collection_change('tokenTemplateList');
      RETURN NULL;
    WHEN 'map_view' THEN
      PERFORM public.notify_collection_change('mapList');
      RETURN NULL;
    WHEN 'game_session', 'session_member' THEN
      -- Activity touches accompany every play-map write; they must not turn
      -- keyed token/note updates into full collection reloads.
      IF TG_TABLE_NAME = 'game_session' AND TG_OP = 'UPDATE' THEN
        refresh_maps := (old_row - ARRAY['last_activity_at', 'expires_at'])
          IS DISTINCT FROM (new_row - ARRAY['last_activity_at', 'expires_at'])
          OR (new_row->>'expires_at')::timestamptz < (old_row->>'expires_at')::timestamptz;
      END IF;
      FOR target_session_id IN
        SELECT DISTINCT value FROM unnest(ARRAY[
          CASE WHEN TG_TABLE_NAME = 'game_session' THEN old_row->>'id' ELSE old_row->>'session_id' END,
          CASE WHEN TG_TABLE_NAME = 'game_session' THEN new_row->>'id' ELSE new_row->>'session_id' END
        ]) AS sessions(value) WHERE value IS NOT NULL
      LOOP
        PERFORM public.notify_session_collection_change(target_session_id, refresh_maps);
      END LOOP;
      RETURN NULL;
    WHEN 'map' THEN
      PERFORM public.notify_collection_change('mapList');
      FOR target_map_id IN
        SELECT DISTINCT value FROM unnest(ARRAY[old_row->>'id', new_row->>'id']) AS maps(value)
        WHERE value IS NOT NULL
      LOOP
        PERFORM public.notify_collection_change('map:' || target_map_id || ':details');
        IF TG_OP <> 'UPDATE'
          OR old_row->'id' IS DISTINCT FROM new_row->'id'
          OR old_row->'owner_id' IS DISTINCT FROM new_row->'owner_id'
          OR old_row->'public' IS DISTINCT FROM new_row->'public'
          OR old_row->'kind' IS DISTINCT FROM new_row->'kind'
          OR old_row->'session_id' IS DISTINCT FROM new_row->'session_id' THEN
          PERFORM public.notify_collection_change('mapSharedWith');
          PERFORM public.notify_collection_change('map:' || target_map_id || ':tokens');
          PERFORM public.notify_collection_change('map:' || target_map_id || ':notes');
        END IF;
      END LOOP;
      -- Session pages list all their maps, including names and ordering.
      IF TG_OP <> 'UPDATE'
        OR old_row->'session_id' IS DISTINCT FROM new_row->'session_id'
        OR old_row->'name' IS DISTINCT FROM new_row->'name'
        OR old_row->'session_order' IS DISTINCT FROM new_row->'session_order' THEN
        FOR target_session_id IN
          SELECT DISTINCT value FROM unnest(ARRAY[old_row->>'session_id', new_row->>'session_id']) AS sessions(value)
          WHERE value IS NOT NULL
        LOOP
          PERFORM public.notify_session_collection_change(target_session_id);
        END LOOP;
      END IF;
      RETURN NULL;
    ELSE
      NULL;
  END CASE;

  -- Include both identities when a row moves maps or its key changes.
  FOR scope IN
    SELECT DISTINCT jsonb_build_object('mapId', value->>'map_id', 'key',
      CASE WHEN TG_TABLE_NAME IN ('note', 'gm_helper_note') THEN value->>'id' END)
    FROM unnest(ARRAY[old_row, new_row]) AS rows(value)
    WHERE value->>'map_id' IS NOT NULL
  LOOP
    target_map_id := scope->>'mapId';
    CASE TG_TABLE_NAME
      WHEN 'note' THEN
        PERFORM public.notify_collection_change('map:' || target_map_id || ':notes', scope->>'key');
        IF TG_OP <> 'UPDATE'
          OR old_row->'map_id' IS DISTINCT FROM new_row->'map_id'
          OR old_row->'pos_x' IS DISTINCT FROM new_row->'pos_x'
          OR old_row->'pos_y' IS DISTINCT FROM new_row->'pos_y' THEN
          PERFORM public.notify_collection_change('map:' || target_map_id || ':details');
          PERFORM public.notify_collection_change('mapList');
        END IF;
      WHEN 'map_member' THEN
        PERFORM public.notify_collection_change('mapSharedWith');
        PERFORM public.notify_collection_change('mapList');
        PERFORM public.notify_collection_change('map:' || target_map_id || ':details');
        PERFORM public.notify_collection_change('map:' || target_map_id || ':tokens');
        PERFORM public.notify_collection_change('map:' || target_map_id || ':notes');
      WHEN 'map_fog_group' THEN
        PERFORM public.notify_collection_change('mapList');
        PERFORM public.notify_collection_change('map:' || target_map_id || ':details');
        PERFORM public.notify_collection_change('map:' || target_map_id || ':tokens');
      WHEN 'map_chunk' THEN
        PERFORM public.notify_collection_change('map:' || target_map_id || ':chunks');
      WHEN 'map_build_plan' THEN
        PERFORM public.notify_collection_change('map:' || target_map_id || ':buildPlan');
      WHEN 'gm_helper_note' THEN
        PERFORM public.notify_collection_change('map:' || target_map_id || ':gmHelpers', scope->>'key');
        IF TG_OP = 'DELETE' THEN
          PERFORM public.notify_collection_change('map:' || target_map_id || ':gmPresentation');
        END IF;
      WHEN 'gm_session_cue' THEN
        PERFORM public.notify_collection_change('map:' || target_map_id || ':gmPresentation');
        PERFORM public.notify_collection_change('session:discovery');
    END CASE;
  END LOOP;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.map
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.map_view
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.map_member
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.map_chunk
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.map_fog_group
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.map_build_plan
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.note
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.gm_helper_note
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.gm_session_cue
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.game_session
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.session_member
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.tile_definition
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.tile_share
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();
--> statement-breakpoint
CREATE OR REPLACE TRIGGER collection_changed AFTER INSERT OR UPDATE OR DELETE ON public.token_template
FOR EACH ROW EXECUTE FUNCTION public.notify_persisted_collection_change();

--> statement-breakpoint
ALTER TABLE public.gm_session_cue DROP CONSTRAINT IF EXISTS gm_session_cue_status_check;
--> statement-breakpoint
ALTER TABLE public.gm_session_cue ADD CONSTRAINT gm_session_cue_status_check CHECK (
  status IN ('waiting', 'playing', 'paused', 'cleared') AND position_ms >= 0 AND image_index >= 0 AND revision > 0
);
