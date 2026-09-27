import { getTableColumns } from 'drizzle-orm';
import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { user } from '@/db/schemas/auth';

export const tileDefinition = pgTable(
  'tile_definition',
  {
    id: text().primaryKey().$defaultFn(ulid),
    name: text().notNull(),
    character: text().notNull(),
    category: text().notNull(),
    color: text().notNull(),
    createdBy: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp().defaultNow().notNull(),
    updatedAt: timestamp()
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('tile_definition_created_by_idx').on(table.createdBy)]
);

export const tileDefinitionColumns = getTableColumns(tileDefinition);
