import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map';

export const mapPresence = pgTable(
  'map_presence',
  {
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    connectionId: uuid().notNull(),
    username: text().notNull(),
    lastSeenAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({
      columns: [table.mapId, table.userId, table.connectionId],
    }),
    index('map_presence_map_last_seen_idx').on(table.mapId, table.lastSeenAt),
  ]
);
