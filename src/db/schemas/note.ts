import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { user } from '@/db/schemas/auth';
import { map } from '@/db/schemas/map';
import { noteVisibilityEnum } from '@/db/schemas/map-domain-enums';

export const note = pgTable(
  'note',
  {
    id: text('id').primaryKey().$defaultFn(ulid),
    mapId: text('map_id')
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    visibility: noteVisibilityEnum('visibility').default('gm_only').notNull(),
    visibilityRules: jsonb('visibility_rules')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    content: jsonb('content')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    posX: integer('pos_x').default(0).notNull(),
    posY: integer('pos_y').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('note_map_id_idx').on(table.mapId)]
);

export const noteSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  ownerId: z.string().min(1),
  visibility: z.enum(['gm_only', 'players', 'custom']),
  visibilityRules: z.record(z.string(), z.unknown()),
  content: z.record(z.string(), z.unknown()),
  posX: z.number().int(),
  posY: z.number().int(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Note = z.infer<typeof noteSchema>;

export const noteListSchema = z.object({
  mapId: z.string().min(1),
});

export const noteInsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  visibility: z.enum(['gm_only', 'players', 'custom']).optional(),
  visibilityRules: z.record(z.string(), z.unknown()).optional(),
  content: z.record(z.string(), z.unknown()).optional(),
  posX: z.number().int().optional(),
  posY: z.number().int().optional(),
});

export const noteUpdateSchema = z
  .object({
    id: z.string().min(1),
    visibility: z.enum(['gm_only', 'players', 'custom']).optional(),
    visibilityRules: z.record(z.string(), z.unknown()).optional(),
    content: z.record(z.string(), z.unknown()).optional(),
    posX: z.number().int().optional(),
    posY: z.number().int().optional(),
  })
  .refine(
    (input) =>
      input.visibility !== undefined ||
      input.visibilityRules !== undefined ||
      input.content !== undefined ||
      input.posX !== undefined ||
      input.posY !== undefined,
    { message: 'At least one field must be updated' }
  );

export const noteDeleteSchema = z.object({
  id: z.string().min(1),
});
