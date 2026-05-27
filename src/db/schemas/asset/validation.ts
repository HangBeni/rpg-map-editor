import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import { assetTypeSchema } from '../enums/validation';
import { asset } from '.';

export const assetSchema = createSelectSchema(asset);

export type Asset = z.infer<typeof assetSchema>;

export const assetInsertSchema = z.object({
  type: assetTypeSchema.default('link'),
  url: z.string().min(1),
  mimeType: z.string().optional(),
});

export const assetUpdateSchema = z
  .object({
    id: z.string().min(1),
    type: assetTypeSchema.default('link'),
    url: z.string().min(1),
    mimeType: z.string().optional(),
  })
  .refine(
    (input) =>
      input.type !== undefined ||
      input.url !== undefined ||
      input.mimeType !== undefined,
    { message: 'At least one field must be updated' }
  );

export const assetDeleteSchema = z.object({
  id: z.string().min(1),
});
