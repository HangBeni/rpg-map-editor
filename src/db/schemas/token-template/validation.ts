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
export const tokenTemplateInsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().optional(),
  iconAssetId: z.string().optional(),
  public: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const tokenTemplateUpdateSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    iconAssetId: z.string().nullable().optional(),
    public: z.boolean().default(false),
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
