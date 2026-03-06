import { index, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { map } from '@/db/schemas/map';
import { fogStateEnum } from '@/db/schemas/map-domain-enums';

export const mapFogChunk = pgTable(
  'map_fog_chunk',
  {
    mapId: text('map_id')
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    chunkX: integer('chunk_x').notNull(),
    chunkY: integer('chunk_y').notNull(),
    state: fogStateEnum('state').default('hidden').notNull(),
    version: integer('version').default(1).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.mapId, table.chunkX, table.chunkY] }),
    index('map_fog_chunk_map_id_idx').on(table.mapId),
  ]
);

export const mapFogChunkSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  state: z.enum(['visible', 'hidden', 'explored']),
  version: z.number().int().positive(),
});

export type MapFogChunk = z.infer<typeof mapFogChunkSchema>;

export const mapFogChunkListSchema = z.object({
  mapId: z.string().min(1),
});

export const mapFogChunkUpsertSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  state: z.enum(['visible', 'hidden', 'explored']),
  version: z.number().int().positive().optional(),
});

export const mapFogChunkDeleteSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
});
