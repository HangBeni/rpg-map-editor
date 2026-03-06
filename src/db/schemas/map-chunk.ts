import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { map } from '@/db/schemas/map';

export const mapChunk = pgTable(
  'map_chunk',
  {
    mapId: text('map_id')
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    chunkX: integer('chunk_x').notNull(),
    chunkY: integer('chunk_y').notNull(),
    layer: text('layer').notNull(),
    tiles: jsonb('tiles')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    version: integer('version').default(1).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.mapId, table.chunkX, table.chunkY, table.layer],
    }),
    index('map_chunk_map_id_idx').on(table.mapId),
  ]
);

export const mapChunkSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  layer: z.string().min(1),
  tiles: z.record(z.string(), z.unknown()),
  version: z.number().int().positive(),
});

export type MapChunk = z.infer<typeof mapChunkSchema>;

export const mapChunkListSchema = z.object({
  mapId: z.string().min(1),
});

export const mapChunkUpsertSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  layer: z.string().min(1),
  tiles: z.record(z.string(), z.unknown()),
  version: z.number().int().positive().optional(),
});

export const mapChunkDeleteSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  layer: z.string().min(1),
});
