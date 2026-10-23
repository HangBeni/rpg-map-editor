import { TRPCError } from '@trpc/server';
import { eq, sql } from 'drizzle-orm';

import type { DbTransaction } from '@/db';
import { map } from '@/db/schema';
import { withMapSessionActivity } from '@/db/session-cleanup';
import {
  isMapPlacementWithinBounds,
  MAP_BOUNDS_ERROR,
} from '@/utils/map-bounds';

export function assertPlayMapPosition(
  current: typeof map.$inferSelect,
  x: number,
  y: number,
  size = 1
) {
  if (
    current.kind === 'play' &&
    !isMapPlacementWithinBounds(current, x, y, size)
  )
    throw new TRPCError({ code: 'BAD_REQUEST', message: MAP_BOUNDS_ERROR });
}

/** All spatial writers lock the map first, then mutate content and recompute bounds. */
export async function withMapBounds<T>(
  mapId: string,
  write: (tx: DbTransaction, current: typeof map.$inferSelect) => Promise<T>,
  shouldRecompute: (result: T) => boolean = () => true
) {
  return withMapSessionActivity(mapId, async (tx) => {
    const [locked] = await tx
      .select()
      .from(map)
      .where(eq(map.id, mapId))
      .for('update');
    if (!locked) throw new TRPCError({ code: 'NOT_FOUND' });
    const result = await write(tx, locked);
    if (locked.kind === 'play' || !shouldRecompute(result)) return result;
    const [current] = await tx.select().from(map).where(eq(map.id, mapId));
    if (!current) throw new TRPCError({ code: 'NOT_FOUND' });
    // Aggregate on the server; tile payloads never travel to the client for bounds.
    const extent = await tx.execute<{
      min_x: number;
      min_y: number;
      max_x: number;
      max_y: number;
    }>(sql`
      WITH token_positions AS (
        SELECT pos_x::bigint AS x, pos_y::bigint AS y,
               CASE WHEN metadata->>'gridSize' ~ '^(10|[1-9])$'
                 THEN (metadata->>'gridSize')::integer ELSE 1 END AS size
        FROM token_instance WHERE map_id = ${mapId}
      ), positions AS (
        SELECT x, y FROM token_positions
        UNION ALL
        SELECT x + size - 1, y + size - 1 FROM token_positions
        UNION ALL
        SELECT pos_x, pos_y FROM note WHERE map_id = ${mapId}
        UNION ALL
        SELECT c.chunk_x::bigint * ${current.chunkSize} + (p.xy)[1]::bigint,
               c.chunk_y::bigint * ${current.chunkSize} + (p.xy)[2]::bigint
        FROM map_chunk c
        CROSS JOIN LATERAL jsonb_object_keys(c.tiles) AS k(key)
        CROSS JOIN LATERAL (SELECT regexp_match(k.key, '^(-?[0-9]+)[,|:](-?[0-9]+)$') AS xy) p
        WHERE c.map_id = ${mapId} AND p.xy IS NOT NULL
      )
      SELECT min(x)::integer AS min_x, min(y)::integer AS min_y,
             max(x)::integer AS max_x, max(y)::integer AS max_y FROM positions
    `);
    const points = extent.rows[0];
    // Preserve the current area, including manual overrides. Content and the
    // background may expand it, but ordinary edits must never shrink it.
    const rectMinX = Math.min(
      current.minX,
      points?.min_x ?? current.minX,
      current.backgroundAssetId ? current.backgroundX : current.minX
    );
    const rectMinY = Math.min(
      current.minY,
      points?.min_y ?? current.minY,
      current.backgroundAssetId ? current.backgroundY : current.minY
    );
    const rectMaxX = Math.max(
      current.minX + current.width,
      points?.max_x != null ? points.max_x + 1 : current.minX + current.width,
      current.backgroundAssetId
        ? current.backgroundX + current.backgroundWidth
        : current.minX + current.width
    );
    const rectMaxY = Math.max(
      current.minY + current.height,
      points?.max_y != null ? points.max_y + 1 : current.minY + current.height,
      current.backgroundAssetId
        ? current.backgroundY + current.backgroundHeight
        : current.minY + current.height
    );
    if (
      rectMinX === current.minX &&
      rectMinY === current.minY &&
      rectMaxX === current.minX + current.width &&
      rectMaxY === current.minY + current.height
    )
      return result;
    // Automatic growth keeps the active area square (1:1).
    const side = Math.max(rectMaxX - rectMinX, rectMaxY - rectMinY);
    const anchor = (origin: number, rectMin: number, rectMax: number) => {
      const low = rectMax - side;
      if (origin < low) return low;
      if (origin > rectMin) return rectMin;
      return origin;
    };
    const minX = anchor(current.minX, rectMinX, rectMaxX);
    const minY = anchor(current.minY, rectMinY, rectMaxY);
    await tx
      .update(map)
      .set({
        minX,
        minY,
        width: side,
        height: side,
        // Keep the background stretched over the whole active area.
        ...(current.backgroundAssetId
          ? {
              backgroundX: minX,
              backgroundY: minY,
              backgroundWidth: side,
              backgroundHeight: side,
            }
          : {}),
      })
      .where(eq(map.id, mapId));
    return result;
  });
}
