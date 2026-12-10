import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map';

export const gmHelperNote = pgTable(
  'gm_helper_note',
  {
    id: text().primaryKey().$defaultFn(ulid),
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    createdBy: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    description: text(),
    kind: text().$type<'text' | 'image' | 'audio'>().notNull(),
    textBody: text(),
    assetId: text().references(() => asset.id, { onDelete: 'restrict' }),
    imageAssetIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    altText: text(),
    posX: integer().notNull(),
    posY: integer().notNull(),
    revision: integer().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('gm_helper_note_map_id_idx').on(table.mapId),
    check(
      'gm_helper_note_kind_check',
      sql`${table.kind} IN ('text', 'image', 'audio')`
    ),
    check('gm_helper_note_revision_check', sql`${table.revision} > 0`),
    check(
      'gm_helper_note_content_check',
      sql`(
        (${table.kind} = 'text' AND ${table.textBody} IS NOT NULL AND ${table.assetId} IS NULL AND ${table.altText} IS NULL AND ${table.imageAssetIds} = ARRAY[]::text[])
        OR (${table.kind} = 'image' AND ${table.textBody} IS NULL AND ${table.assetId} IS NULL AND cardinality(${table.imageAssetIds}) > 0)
        OR (${table.kind} = 'audio' AND ${table.textBody} IS NULL AND ${table.assetId} IS NOT NULL AND ${table.altText} IS NULL AND ${table.imageAssetIds} = ARRAY[]::text[])
      )`
    ),
  ]
);
