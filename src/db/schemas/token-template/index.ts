import { getTableColumns } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset, assetCols } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';

import {
  createDefaultTokenTemplateMetadata,
  type TokenTemplateMetadata,
} from './metadata/validation';

export const tokenTemplate = pgTable('token_template', {
  id: text().primaryKey().$defaultFn(ulid),
  name: text().notNull(),
  description: text(),
  iconAssetId: text().references(() => asset.id, {
    onDelete: 'set null',
  }),
  public: boolean().notNull().default(false),
  version: integer().notNull().default(1),
  metadata: jsonb()
    .$type<TokenTemplateMetadata>()
    .default(createDefaultTokenTemplateMetadata())
    .notNull(),
  createdBy: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  modifiedBy: text().references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const tokenTemplateCols = getTableColumns(tokenTemplate);
export const { iconAssetId, ...restOfTokenTemplateCols } = tokenTemplateCols;
export const tokenTemplateWithAssetCols = {
  ...restOfTokenTemplateCols,
  iconAsset: assetCols,
};
