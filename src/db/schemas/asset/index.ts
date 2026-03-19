import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { user } from '@/db/schemas/auth';
import { assetTypeEnum } from '@/db/schemas/enums/map-domain-enums';

export const asset = pgTable(
  'asset',
  {
    id: text().primaryKey().$defaultFn(ulid),
    type: assetTypeEnum().array().default([]).notNull(),
    url: text().notNull(),
    mimeType: text(),
    sizeBytes: integer(),
    createdBy: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('asset_created_by_idx').on(table.createdBy)]
);
