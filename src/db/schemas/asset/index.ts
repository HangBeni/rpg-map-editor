import { getTableColumns } from 'drizzle-orm';
import {
  boolean,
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
    // Human-friendly display name; null falls back to the file name in the UI.
    name: text(),
    // Bounding box in the model's native units; only set for model assets.
    width: doublePrecision(),
    depth: doublePrecision(),
    height: doublePrecision(),
    // When true the model is stretched to fill its cell edge-to-edge on that
    // axis instead of keeping its native aspect ratio. Only meaningful for
    // model assets. fillsX = map X (3D X), fillsY = map Y (3D Z).
    fillsX: boolean().default(false).notNull(),
    fillsY: boolean().default(false).notNull(),
    createdBy: text().references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('asset_created_by_idx').on(table.createdBy)]
);

export const assetCols = getTableColumns(asset);
