import { index, integer, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { user } from '@/db/schemas/auth';
import { assetTypeEnum } from '@/db/schemas/map-domain-enums';

export const asset = pgTable(
  'asset',
  {
    id: text('id').primaryKey().$defaultFn(ulid),
    type: assetTypeEnum('type').array().default([]).notNull(),
    url: text('url').notNull(),
    mimeType: text('mime_type'),
    sizeBytes: integer('size_bytes'),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index('asset_created_by_idx').on(table.createdBy)]
);

export const assetSchema = z.object({
  id: z.string().min(1),
  type: z.array(z.enum(['image', 'audio', 'video', 'link'])),
  url: z.string().min(1),
  mimeType: z.string().nullable(),
  sizeBytes: z.number().int().nullable(),
  createdBy: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Asset = z.infer<typeof assetSchema>;

export const assetInsertSchema = z.object({
  id: z.string().min(1).optional(),
  type: z.array(z.enum(['image', 'audio', 'video', 'link'])).default([]),
  url: z.string().min(1),
  mimeType: z.string().optional(),
  sizeBytes: z.number().int().optional(),
});

export const assetUpdateSchema = z
  .object({
    id: z.string().min(1),
    type: z.array(z.enum(['image', 'audio', 'video', 'link'])).optional(),
    url: z.string().min(1).optional(),
    mimeType: z.string().nullable().optional(),
    sizeBytes: z.number().int().nullable().optional(),
  })
  .refine(
    (input) =>
      input.type !== undefined ||
      input.url !== undefined ||
      input.mimeType !== undefined ||
      input.sizeBytes !== undefined,
    { message: 'At least one field must be updated' }
  );

export const assetDeleteSchema = z.object({
  id: z.string().min(1),
});
