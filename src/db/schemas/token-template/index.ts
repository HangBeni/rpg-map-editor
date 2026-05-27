import { getTableColumns } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset, assetCols } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';

export const tokenTemplate = pgTable(
  'token_template',
  {
    id: text().primaryKey().$defaultFn(ulid),
    name: text().notNull(),
    description: text(),
    iconAssetId: text().references(() => asset.id, {
      onDelete: 'set null',
    }),
    public: boolean().notNull().default(false),
    metadata: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    createdBy: text()
      .notNull()
      .references(() => user.id, {
        onDelete: 'cascade',
      }),
    createdAt: timestamp().defaultNow().notNull(),
    updatedAt: timestamp()
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('token_template_created_by_idx').on(table.createdBy)]
);

export const tokenTemplateCols = getTableColumns(tokenTemplate);
export const { iconAssetId, ...restOfTokenTemplateCols } = tokenTemplateCols;
export const tokenTemplateWithAssetCols = {
  ...restOfTokenTemplateCols,
  iconAsset: assetCols,
};
