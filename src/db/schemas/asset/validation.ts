import { z } from 'zod';

import { assetTypeSchema } from '../enums/validation';

export const assetSchema = z.object({
  id: z.string().min(1),
  type: z.array(assetTypeSchema),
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
  type: z.array(assetTypeSchema).default([]),
  url: z.string().min(1),
  mimeType: z.string().optional(),
  sizeBytes: z.number().int().optional(),
});

export const assetUpdateSchema = z
  .object({
    id: z.string().min(1),
    type: z.array(assetTypeSchema).optional(),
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
