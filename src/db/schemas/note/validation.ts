import z from 'zod';

import { noteVisibilitySchema } from '../enums/validation';

export const noteSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  ownerId: z.string().min(1),
  visibility: noteVisibilitySchema,
  visibilityRules: z.record(z.string(), z.unknown()),
  content: z.record(z.string(), z.unknown()),
  posX: z.number().int(),
  posY: z.number().int(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Note = z.infer<typeof noteSchema>;

export const noteListSchema = z.object({
  mapId: z.string().min(1),
});

export const noteInsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  visibility: noteVisibilitySchema.optional(),
  visibilityRules: z.record(z.string(), z.unknown()).optional(),
  content: z.record(z.string(), z.unknown()).optional(),
  posX: z.number().int().optional(),
  posY: z.number().int().optional(),
});

export const noteUpdateSchema = z
  .object({
    id: z.string().min(1),
    visibility: noteVisibilitySchema.optional(),
    visibilityRules: z.record(z.string(), z.unknown()).optional(),
    content: z.record(z.string(), z.unknown()).optional(),
    posX: z.number().int().optional(),
    posY: z.number().int().optional(),
  })
  .refine(
    (input) =>
      input.visibility !== undefined ||
      input.visibilityRules !== undefined ||
      input.content !== undefined ||
      input.posX !== undefined ||
      input.posY !== undefined,
    { message: 'At least one field must be updated' }
  );

export const noteDeleteSchema = z.object({
  id: z.string().min(1),
});
