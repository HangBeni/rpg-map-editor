import { getTableColumns } from 'drizzle-orm';
import {
  doublePrecision,
  index,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { user } from '@/db/schemas/auth';
import { assetTypeEnum } from '@/db/schemas/enums';

export const asset = pgTable(
  'asset',
  {
    id: text().primaryKey().$defaultFn(ulid),
    type: assetTypeEnum().default('link').notNull(),
    url: text().notNull(),
    mimeType: text(),
    // Bounding box in the model's native units; only set for model assets.
    width: doublePrecision(),
    depth: doublePrecision(),
    height: doublePrecision(),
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

export const assetCols = getTableColumns(asset);
