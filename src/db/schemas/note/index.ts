import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { user } from '@/db/schemas/auth';
import { noteVisibilityEnum } from '@/db/schemas/enums';
import { map } from '@/db/schemas/map';

export const note = pgTable(
  'note',
  {
    id: text().primaryKey().$defaultFn(ulid),
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    ownerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    visibility: noteVisibilityEnum().default('gm_only').notNull(),
    visibilityRules: jsonb()
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    visibilityUserIds: text().array().$type<string[]>().default([]).notNull(),
    content: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    posX: integer().default(0).notNull(),
    posY: integer().default(0).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('note_map_id_idx').on(table.mapId)]
);
