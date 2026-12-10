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

import { asset } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';

export const tileDefinition = pgTable(
  'tile_definition',
  {
    id: text().primaryKey().$defaultFn(ulid),
    name: text().notNull(),
    character: text(),
    assetId: text().references(() => asset.id, { onDelete: 'set null' }),
    width: integer().default(1).notNull(),
    height: integer().default(1).notNull(),
    complexLayout: jsonb().$type<
      Array<{
        x: number;
        y: number;
        width: number;
        height: number;
        rotation: 0 | 90 | 180 | 270;
        key: string;
        name: string;
        mimeType: string;
      }>
    >(),
    category: text().notNull(),
    color: text().notNull(),
    createdBy: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('tile_definition_created_by_idx').on(table.createdBy)]
);

export const tileDefinitionColumns = getTableColumns(tileDefinition);
