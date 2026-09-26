import { getTableColumns } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';

import { asset } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';

export const map = pgTable(
  'map',
  {
    id: text().primaryKey().$defaultFn(ulid),
    ownerId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    width: integer().notNull(),
    height: integer().notNull(),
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
  (table) => [index('map_owner_id_idx').on(table.ownerId)]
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
