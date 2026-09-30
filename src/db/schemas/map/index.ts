/* eslint-disable import/no-cycle -- Foreign-key callbacks defer the intentional map/session cycle. */
import { getTableColumns, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';
import { mapKindEnum } from '@/db/schemas/enums';
import { gameSession } from '@/db/schemas/game-session';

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
    createdAt: timestamp().defaultNow().notNull(),
    updatedAt: timestamp()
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
export const mapColumns = getTableColumns(map);

// A row means a private map share has not yet been opened by this user.
export const mapView = pgTable(
  'map_view',
  {
    mapId: text()
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.mapId, table.userId] })]
);
