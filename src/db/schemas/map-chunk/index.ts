import { getTableColumns } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
} from 'drizzle-orm/pg-core';

import { map, mapColumns } from '@/db/schemas/map';

export const mapChunk = pgTable(
  'map_chunk',
  {
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    chunkX: integer().notNull(),
    chunkY: integer().notNull(),
    layer: text().notNull(),
    tiles: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    version: integer().default(1).notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.mapId, table.chunkX, table.chunkY, table.layer],
    }),
    index('map_chunk_map_id_idx').on(table.mapId),
  ]
);
export const mapChunkColumns = getTableColumns(mapChunk);
export const { mapId: _, ...mapChunkColumnsWithoutMapId } =
  getTableColumns(mapChunk);
export const mapWithChunksColumns = {
  ...mapChunkColumnsWithoutMapId,
  map: mapColumns,
};
