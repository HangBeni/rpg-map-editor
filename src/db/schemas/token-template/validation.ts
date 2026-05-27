import { createSelectSchema } from 'drizzle-zod';
import z from 'zod';

import { assetSchema } from '../asset/validation';
import { tokenTemplate } from '.';

export const tokenTemplateSchema = createSelectSchema(tokenTemplate);
export const tokenTemplateWithAssetSchema = tokenTemplateSchema
  .extend({
    iconAsset: assetSchema.nullable(),
  })
  .omit({ iconAssetId: true });

export type TokenTemplate = z.infer<typeof tokenTemplateSchema>;
export type TokenTemplateWithAsset = z.infer<
  typeof tokenTemplateWithAssetSchema
>;

export const tokenTemplateUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  iconAssetId: z.string().nullable().optional(),
  public: z.boolean().default(false),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const tokenTemplateDeleteSchema = z.object({
  id: z.string().min(1),
});

export const tokenTemplateInsertSchema = tokenTemplateUpsertSchema;
export const tokenTemplateUpdateSchema = tokenTemplateUpsertSchema.required({
  id: true,
});

export type TokenTemplateUpsert = z.infer<typeof tokenTemplateUpsertSchema>;
export type TokenTemplateDelete = z.infer<typeof tokenTemplateDeleteSchema>;
