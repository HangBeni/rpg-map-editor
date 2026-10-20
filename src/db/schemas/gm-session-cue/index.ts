import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset } from '@/db/schemas/asset';
import { gmHelperNote } from '@/db/schemas/gm-helper-note';
import { gameSession, map } from '@/db/schemas/map-session';

export const gmSessionCue = pgTable(
  'gm_session_cue',
  {
    id: text().primaryKey().$defaultFn(ulid),
    sessionId: text()
      .notNull()
      .references(() => gameSession.id, { onDelete: 'cascade' }),
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    slot: text().$type<'visual' | 'audio'>().notNull(),
    kind: text().$type<'text' | 'image' | 'audio' | 'cleared'>().notNull(),
    helperNoteId: text().references(() => gmHelperNote.id, {
      onDelete: 'set null',
    }),
    textBody: text(),
    assetId: text().references(() => asset.id, { onDelete: 'restrict' }),
    imageAssetIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    imageIndex: integer().notNull().default(0),
    altText: text(),
    status: text()
      .$type<'waiting' | 'playing' | 'paused' | 'cleared'>()
      .notNull()
      .default('playing'),
    positionMs: integer().notNull().default(0),
    startedAt: timestamp({ withTimezone: true }),
    revision: integer().notNull().default(1),
    updatedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('gm_session_cue_map_idx').on(table.mapId),
    uniqueIndex('gm_session_cue_session_slot_idx').on(
      table.sessionId,
      table.slot
    ),
    check(
      'gm_session_cue_slot_check',
      sql`${table.slot} IN ('visual', 'audio')`
    ),
    check(
      'gm_session_cue_content_check',
      sql`(
        (${table.slot} = 'visual' AND ${table.kind} IN ('text', 'image', 'cleared') AND
          ((${table.kind} = 'text' AND ${table.textBody} IS NOT NULL AND ${table.assetId} IS NULL AND ${table.imageAssetIds} = ARRAY[]::text[]) OR
           (${table.kind} = 'image' AND ${table.assetId} IS NULL AND ${table.textBody} IS NULL AND cardinality(${table.imageAssetIds}) > 0) OR
           (${table.kind} = 'cleared' AND ${table.textBody} IS NULL AND ${table.assetId} IS NULL AND ${table.imageAssetIds} = ARRAY[]::text[])))
        OR (${table.slot} = 'audio' AND ${table.kind} IN ('audio', 'cleared') AND
          ((${table.kind} = 'audio' AND ${table.assetId} IS NOT NULL AND ${table.textBody} IS NULL AND ${table.imageAssetIds} = ARRAY[]::text[]) OR
           (${table.kind} = 'cleared' AND ${table.textBody} IS NULL AND ${table.assetId} IS NULL AND ${table.imageAssetIds} = ARRAY[]::text[])))
      )`
    ),
    check(
      'gm_session_cue_status_check',
      sql`${table.status} IN ('waiting', 'playing', 'paused', 'cleared') AND ${table.positionMs} >= 0 AND ${table.imageIndex} >= 0 AND ${table.revision} > 0`
    ),
  ]
);
