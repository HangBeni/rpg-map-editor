import { index, integer, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { fogStateEnum } from '@/db/schemas/enums/map-domain-enums';
import { map } from '@/db/schemas/map';

export const mapFogChunk = pgTable(
  'map_fog_chunk',
  {
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    chunkX: integer().notNull(),
    chunkY: integer().notNull(),
    state: fogStateEnum().default('hidden').notNull(),
    version: integer().default(1).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.mapId, table.chunkX, table.chunkY] }),
    index('map_fog_chunk_map_id_idx').on(table.mapId),
  ]
);
