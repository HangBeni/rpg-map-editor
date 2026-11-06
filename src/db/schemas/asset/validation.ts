import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import { asset } from '.';
import { assetTypeSchema } from '../enums/validation';

export const assetSchema = createSelectSchema(asset);

export type Asset = z.infer<typeof assetSchema>;

/** Model metadata for previews/exports; `url` is a temporary signed URL. */
export type ModelAssetInfo = Pick<
  Asset,
  'id' | 'url' | 'mimeType' | 'width' | 'depth' | 'height' | 'fillsX' | 'fillsY'
>;

export const assetUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  type: assetTypeSchema.default('link'),
  url: z.string().min(1),
  mimeType: z.string().nullable().optional(),
  name: z.string().max(120).nullable().optional(),
});

export const assetDeleteSchema = z.object({
  id: z.string().min(1),
});

export const assetRenameSchema = z.object({
  id: z.string().min(1),
  name: z.string().max(120).nullable(),
});

export const assetInsertSchema = assetUpsertSchema;
export const assetUpdateSchema = assetUpsertSchema.required({ id: true });

export type AssetUpsert = z.infer<typeof assetUpsertSchema>;
export type AssetDelete = z.infer<typeof assetDeleteSchema>;
export type AssetRename = z.infer<typeof assetRenameSchema>;
