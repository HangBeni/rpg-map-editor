import { sql } from 'drizzle-orm';

import { mapFogGroup, tokenInstance } from '@/db/schema';
import type { MapRole } from '@/db/schemas/enums/validation';

/** At least one footprint cell must be outside every hidden group. */
export function tokenVisibleThroughFog(role: MapRole) {
  if (role === 'owner' || role === 'gm') return undefined;
  const size = sql`CASE WHEN jsonb_typeof(${tokenInstance.metadata}->'gridSize') = 'number'
    AND (${tokenInstance.metadata}->>'gridSize') ~ '^(10|[1-9])$'
    THEN (${tokenInstance.metadata}->>'gridSize')::integer ELSE 1 END`;
  return sql`EXISTS (
    SELECT 1 FROM generate_series(0, (${size}) - 1) AS fog_x(dx)
    CROSS JOIN generate_series(0, (${size}) - 1) AS fog_y(dy)
    WHERE NOT EXISTS (
      SELECT 1 FROM ${mapFogGroup}
      WHERE ${mapFogGroup.mapId} = ${tokenInstance.mapId}
        AND ${mapFogGroup.revealed} = false
        AND ${mapFogGroup.tiles} ? ((${tokenInstance.posX} + dx)::text || ':' || (${tokenInstance.posY} + dy)::text)
    )
  )`;
}
