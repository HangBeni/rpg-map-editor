import {
  bigserial,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { map } from '@/db/schemas/map';

export const mapEventLog = pgTable(
  'map_event_log',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    eventType: text().notNull(),
    payload: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp().defaultNow().notNull(),
  },
  (table) => [index('map_event_log_map_id_idx').on(table.mapId)]
);
