import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { user } from '@/db/schemas/auth';
import { mapRoleEnum } from '@/db/schemas/enums';
import { gameSession } from '@/db/schemas/game-session';

export const sessionMember = pgTable(
  'session_member',
  {
    sessionId: text()
      .notNull()
      .references(() => gameSession.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: mapRoleEnum().notNull(),
    joinedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.userId] }),
    index('session_member_user_id_idx').on(table.userId),
  ]
);
