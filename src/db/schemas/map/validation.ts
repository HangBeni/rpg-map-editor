import { z } from 'zod';

import { mapChunkSchema } from '../map-chunk/validation';

export const mapSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const mapWithChunksSchema = mapSchema.extend({
  chunks: z.array(mapChunkSchema.omit({ mapId: true })),
});
export const mapUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
});

export const mapDeleteSchema = z.object({
  id: z.string().min(1),
});

export function getDefaultMapValues(): MapUpsert {
  return {
    name: '',
    width: 24,
    height: 18,
    chunkSize: 8,
  };
}

export type MapWithChunks = z.infer<typeof mapWithChunksSchema>;
export type MapUpsert = z.infer<typeof mapUpsertSchema>;
export type MapDelete = z.infer<typeof mapDeleteSchema>;
