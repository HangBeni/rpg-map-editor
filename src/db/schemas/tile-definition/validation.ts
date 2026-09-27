import { z } from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

export const tileAppearanceSchema = z.object({
  kind: z.literal('character'),
  character: z
    .string()
    .refine(
      (value) => Array.from(value).length === 1 && !/\p{Cc}/u.test(value)
    ),
  name: z.string().min(1),
  category: z.string().min(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export const tileDefinitionInsertSchema = z.object({
  name: z.string().trim().min(1).max(40),
  character: tileAppearanceSchema.shape.character,
  category: z.string().trim().min(1).max(32),
  color: tileAppearanceSchema.shape.color,
});

export const tileDefinitionUpdateSchema = tileDefinitionInsertSchema.extend({
  id: z.string().min(1),
});

export const tileDefinitionDeleteSchema = z.object({
  id: z.string().min(1),
});

export const tileDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  character: tileAppearanceSchema.shape.character,
  category: z.string(),
  color: tileAppearanceSchema.shape.color,
  createdBy: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const tileStrokeChangeSchema = z.object({
  x: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  y: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  expected: z.json().nullable(),
  next: z.json().nullable(),
});

export const tileStrokeSchema = z.object({
  mapId: z.string().min(1),
  changes: z
    .array(tileStrokeChangeSchema)
    .min(1)
    .max(512)
    .refine(
      (changes) =>
        new Set(changes.map(({ x, y }) => `${x}:${y}`)).size === changes.length,
      'A stroke cannot change a cell more than once'
    ),
});

export type TileAppearance = z.infer<typeof tileAppearanceSchema>;
export type TileDefinition = z.infer<typeof tileDefinitionSchema>;
export type TileDefinitionInsert = z.infer<typeof tileDefinitionInsertSchema>;
export type TileDefinitionUpdate = z.infer<typeof tileDefinitionUpdateSchema>;
export type TileStrokeChange = z.infer<typeof tileStrokeChangeSchema>;
export type TileStroke = z.infer<typeof tileStrokeSchema>;
