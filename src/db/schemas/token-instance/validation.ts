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

export const tokenInstanceUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().nullable().optional(),
  posX: z.number().int().default(0),
  posY: z.number().int().default(0),
  rotation: z.number().int().default(0),
  visibility: tokenVisibilitySchema.default('public'),
  version: z.number().int().positive().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const tokenInstanceUpdateInputSchema = z.object({
  id: z.string().min(1),
  posX: z.number().int().optional(),
  posY: z.number().int().optional(),
});

export const tokenInstanceDeleteSchema = z.object({
  id: z.string().min(1),
});

export const tokenInstanceInsertSchema = tokenInstanceUpsertSchema;
export const tokenInstanceUpdateSchema = tokenInstanceUpsertSchema.required({
  id: true,
});

export type TokenInstanceList = z.infer<typeof tokenInstanceListSchema>;
export type TokenInstanceUpsert = z.infer<typeof tokenInstanceUpsertSchema>;
export type TokenInstanceUpdateInput = z.infer<
  typeof tokenInstanceUpdateInputSchema
>;
export type TokenInstanceDelete = z.infer<typeof tokenInstanceDeleteSchema>;
