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
import { tokenVisibilityEnum } from '@/db/schemas/enums/map-domain-enums';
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
    ownerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    version: integer().default(1).notNull(),
    metadata: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp().defaultNow().notNull(),
    updatedAt: timestamp()
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('token_instance_map_id_idx').on(table.mapId),
    index('token_instance_map_pos_idx').on(table.mapId, table.posX, table.posY),
  ]
);
