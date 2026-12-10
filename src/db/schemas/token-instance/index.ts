import { getTableColumns } from 'drizzle-orm';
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
import { tokenVisibilityEnum } from '@/db/schemas/enums';
import { map } from '@/db/schemas/map';
import { tokenTemplate } from '@/db/schemas/token-template';

export const tokenInstance = pgTable(
  'token_instance',
  {
    id: text().primaryKey().$defaultFn(ulid),
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    templateId: text()
      .notNull()
      .references(() => tokenTemplate.id, { onDelete: 'restrict' }),
    nameOverride: text(),
    posX: integer().default(0).notNull(),
    posY: integer().default(0).notNull(),
    rotation: integer().default(0).notNull(),
    visibility: tokenVisibilityEnum().default('public').notNull(),
    ownerId: text().references(() => user.id, { onDelete: 'set null' }),
    modifiedBy: text().references(() => user.id, { onDelete: 'set null' }),
    version: integer().default(1).notNull(),
    metadata: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('token_instance_map_pos_idx').on(table.mapId, table.posX, table.posY),
  ]
);

export const tokenInstanceCols = getTableColumns(tokenInstance);
