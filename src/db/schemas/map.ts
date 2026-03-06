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

export const map = pgTable(
  'map',
  {
    id: text('id').primaryKey().$defaultFn(ulid),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    chunkSize: integer('chunk_size').notNull(),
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
  (table) => [index('map_owner_id_idx').on(table.ownerId)]
);

export const mapSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Map = z.infer<typeof mapSchema>;

export const mapInsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const mapUpdateSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1).optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    chunkSize: z.number().int().positive().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.width !== undefined ||
      input.height !== undefined ||
      input.chunkSize !== undefined ||
      input.metadata !== undefined,
    { message: 'At least one field must be updated' }
  );

export const mapDeleteSchema = z.object({
  id: z.string().min(1),
});
