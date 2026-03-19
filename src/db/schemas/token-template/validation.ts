import z from 'zod';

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
