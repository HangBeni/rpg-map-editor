// These tables reference each other, so declare them together without cyclic imports.
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';
import { mapKindEnum } from '@/db/schemas/enums';

export const gameSession = pgTable(
  'game_session',
  {
    id: text().primaryKey().$defaultFn(ulid),
    ownerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    showTiles: boolean().notNull().default(false),
    allowGuests: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    lastActivityAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    currentMapId: text().references((): AnyPgColumn => map.id, {
      onDelete: 'set null',
    }),
  },
  (table) => [
    index('game_session_expires_at_idx').on(table.expiresAt),
    index('game_session_owner_id_idx').on(table.ownerId),
    index('game_session_current_map_id_idx').on(table.currentMapId),
  ]
);

export const map = pgTable(
  'map',
  {
    id: text().primaryKey().$defaultFn(ulid),
    kind: mapKindEnum().notNull().default('saved'),
    sessionId: text().references((): AnyPgColumn => gameSession.id, {
      onDelete: 'cascade',
    }),
    sourceMapId: text().references((): AnyPgColumn => map.id),
    sessionOrder: integer(),
    ownerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
    minX: integer().notNull().default(0),
    minY: integer().notNull().default(0),
    initialWidth: integer().notNull().default(16),
    initialHeight: integer().notNull().default(16),
    backgroundX: integer().notNull().default(0),
    backgroundY: integer().notNull().default(0),
    backgroundWidth: integer().notNull().default(16),
    backgroundHeight: integer().notNull().default(16),
    chunkSize: integer().notNull(),
    public: boolean().notNull().default(false),
    backgroundAssetId: text().references(() => asset.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('map_owner_id_idx').on(table.ownerId),
    index('map_session_id_idx').on(table.sessionId),
    index('map_source_map_id_idx').on(table.sourceMapId),
    check(
      'map_session_kind_check',
      sql`(
      ${table.kind} = 'saved' AND ${table.sessionId} IS NULL
      AND ${table.sourceMapId} IS NULL AND ${table.sessionOrder} IS NULL
    ) OR (
      ${table.kind} = 'play' AND ${table.sessionId} IS NOT NULL
      AND ${table.public} = false
    )`
    ),
  ]
);
