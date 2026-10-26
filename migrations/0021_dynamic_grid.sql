ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "min_x" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "min_y" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "initial_width" integer DEFAULT 16 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "initial_height" integer DEFAULT 16 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "background_x" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "background_y" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "background_width" integer DEFAULT 16 NOT NULL;--> statement-breakpoint
ALTER TABLE "map" ADD COLUMN IF NOT EXISTS "background_height" integer DEFAULT 16 NOT NULL;
--> statement-breakpoint
UPDATE "map" SET initial_width = width, initial_height = height, background_width = width, background_height = height;
--> statement-breakpoint
WITH positions AS (
  SELECT map_id, pos_x::bigint AS x, pos_y::bigint AS y FROM token_instance
  UNION ALL SELECT map_id, pos_x, pos_y FROM note
  UNION ALL
  SELECT c.map_id, c.chunk_x::bigint * m.chunk_size + (p.xy)[1]::bigint,
         c.chunk_y::bigint * m.chunk_size + (p.xy)[2]::bigint
  FROM map_chunk c JOIN "map" m ON m.id = c.map_id
  CROSS JOIN LATERAL jsonb_object_keys(c.tiles) AS k(key)
  CROSS JOIN LATERAL (SELECT regexp_match(k.key, '^(-?[0-9]+)[,|:](-?[0-9]+)$') AS xy) p
  WHERE p.xy IS NOT NULL
), bounds AS (
  SELECT map_id, min(x) AS min_x, min(y) AS min_y, max(x) AS max_x, max(y) AS max_y
  FROM positions GROUP BY map_id
)
UPDATE "map" m SET min_x = least(0, b.min_x), min_y = least(0, b.min_y),
  width = greatest(m.initial_width, b.max_x + 1) - least(0, b.min_x),
  height = greatest(m.initial_height, b.max_y + 1) - least(0, b.min_y)
FROM bounds b WHERE b.map_id = m.id;
