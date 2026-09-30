/* eslint-disable import/no-cycle -- Foreign-key callbacks defer the intentional map/session cycle. */
import {
  index,
  pgTable,
  text,
  timestamp,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map';

export const gameSession = pgTable(
  'game_session',
  {
    id: text().primaryKey().$defaultFn(ulid),
    ownerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastActivityAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    currentMapId: text().references((): AnyPgColumn => map.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    index('game_session_expires_at_idx').on(table.expiresAt),
    index('game_session_owner_id_idx').on(table.ownerId),
    index('game_session_current_map_id_idx').on(table.currentMapId),
  ]
);
