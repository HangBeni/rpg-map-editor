import { getTableColumns } from 'drizzle-orm';
import { pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map-session';

export { map } from '@/db/schemas/map-session';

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
