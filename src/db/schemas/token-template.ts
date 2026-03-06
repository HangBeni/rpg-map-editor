import { index, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { asset } from '@/db/schemas/asset';
import { user } from '@/db/schemas/auth';

export const tokenTemplate = pgTable(
  'token_template',
  {
    id: text('id').primaryKey().$defaultFn(ulid),
    name: text('name').notNull(),
    description: text('description'),
    iconAssetId: text('icon_asset_id').references(() => asset.id, {
      onDelete: 'set null',
    }),
    metadata: jsonb('metadata')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('token_template_created_by_idx').on(table.createdBy)]
);

export const tokenTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  iconAssetId: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  createdBy: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type TokenTemplate = z.infer<typeof tokenTemplateSchema>;

export const tokenTemplateInsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  iconAssetId: z.string().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const tokenTemplateUpdateSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    iconAssetId: z.string().nullable().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  })
  .refine(
    (input) =>
      input.name !== undefined ||
      input.description !== undefined ||
      input.iconAssetId !== undefined ||
      input.metadata !== undefined,
    { message: 'At least one field must be updated' }
  );

export const tokenTemplateDeleteSchema = z.object({
  id: z.string().min(1),
});
