import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { map } from '@/db/schemas/map';

export const mapFogGroup = pgTable(
  'map_fog_group',
  {
    id: text().primaryKey().$defaultFn(ulid),
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    tiles: jsonb().$type<string[]>().notNull().default([]),
    revealed: boolean().notNull().default(false),
    version: integer().notNull().default(1),
  },
  (table) => [index('map_fog_group_map_id_idx').on(table.mapId)]
);
