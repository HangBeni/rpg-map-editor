import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { user } from '@/db/schemas/auth';
import { mapRoleEnum } from '@/db/schemas/enums';
import { map } from '@/db/schemas/map';

export const mapMember = pgTable(
  'map_member',
  {
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: mapRoleEnum().default('player').notNull(),
    joinedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.mapId, table.userId] }),
    index('map_member_user_id_idx').on(table.userId),
  ]
);
