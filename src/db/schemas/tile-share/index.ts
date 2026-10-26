import { index, pgTable, primaryKey, text } from 'drizzle-orm/pg-core';

import { user } from '@/db/schemas/auth';
import { tileDefinition } from '@/db/schemas/tile-definition';

export const tileShare = pgTable(
  'tile_share',
  {
    tileId: text()
      .notNull()
      .references(() => tileDefinition.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.tileId, table.userId] }),
    index('tile_share_user_id_idx').on(table.userId),
  ]
);
