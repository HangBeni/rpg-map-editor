import z from 'zod';

import { tokenVisibilitySchema } from '../enums/validation';

export const tokenInstanceSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().nullable(),
  posX: z.number().int(),
  posY: z.number().int(),
  rotation: z.number().int(),
  visibility: tokenVisibilitySchema,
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
  visibility: tokenVisibilitySchema.optional(),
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
    visibility: tokenVisibilitySchema.optional(),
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
