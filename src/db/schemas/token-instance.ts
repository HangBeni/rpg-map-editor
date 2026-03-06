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
import { tokenVisibilityEnum } from '@/db/schemas/map-domain-enums';
import { tokenTemplate } from '@/db/schemas/token-template';

export const tokenInstance = pgTable(
  'token_instance',
  {
    id: text('id').primaryKey().$defaultFn(ulid),
    mapId: text('map_id')
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    templateId: text('template_id')
      .notNull()
      .references(() => tokenTemplate.id, { onDelete: 'restrict' }),
    nameOverride: text('name_override'),
    posX: integer('pos_x').default(0).notNull(),
    posY: integer('pos_y').default(0).notNull(),
    rotation: integer('rotation').default(0).notNull(),
    visibility: tokenVisibilityEnum('visibility').default('public').notNull(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    version: integer('version').default(1).notNull(),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index('token_instance_map_id_idx').on(table.mapId),
    index('token_instance_map_pos_idx').on(table.mapId, table.posX, table.posY),
  ]
);

export const tokenInstanceSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().nullable(),
  posX: z.number().int(),
  posY: z.number().int(),
  rotation: z.number().int(),
  visibility: z.enum(['public', 'hidden', 'gm_only']),
  ownerId: z.string().min(1),
  version: z.number().int().positive(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type TokenInstance = z.infer<typeof tokenInstanceSchema>;

export const tokenInstanceListSchema = z.object({
  mapId: z.string().min(1),
});

export const tokenInstanceInsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().optional(),
  posX: z.number().int().optional(),
  posY: z.number().int().optional(),
  rotation: z.number().int().optional(),
  visibility: z.enum(['public', 'hidden', 'gm_only']).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const tokenInstanceUpdateInputSchema = z.object({
  id: z.string().min(1),
  posX: z.number().int().optional(),
  posY: z.number().int().optional(),
});

export const tokenInstanceUpdateSchema = z
  .object({
    id: z.string().min(1),
    nameOverride: z.string().nullable().optional(),
    posX: z.number().int().optional(),
    posY: z.number().int().optional(),
    rotation: z.number().int().optional(),
    visibility: z.enum(['public', 'hidden', 'gm_only']).optional(),
    version: z.number().int().positive().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    (input) =>
      input.nameOverride !== undefined ||
      input.posX !== undefined ||
      input.posY !== undefined ||
      input.rotation !== undefined ||
      input.visibility !== undefined ||
      input.version !== undefined ||
      input.metadata !== undefined,
    { message: 'At least one field must be updated' }
  );

export const tokenInstanceDeleteSchema = z.object({
  id: z.string().min(1),
});
