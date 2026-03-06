import {
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map';
import { mapRoleEnum } from '@/db/schemas/map-domain-enums';

export const mapMember = pgTable(
  'map_member',
  {
    mapId: text('map_id')
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: mapRoleEnum('role').default('player').notNull(),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.mapId, table.userId] }),
    index('map_member_user_id_idx').on(table.userId),
  ]
);

export const mapMemberSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(['owner', 'gm', 'player', 'viewer']),
  joinedAt: z.date(),
});

export type MapMember = z.infer<typeof mapMemberSchema>;

export const mapMemberListSchema = z.object({
  mapId: z.string().min(1),
});

export const mapMemberInsertSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(['owner', 'gm', 'player', 'viewer']).optional(),
});

export const mapMemberUpdateSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(['owner', 'gm', 'player', 'viewer']),
});

export const mapMemberDeleteSchema = z.object({
  mapId: z.string().min(1),
  userId: z.string().min(1),
});
