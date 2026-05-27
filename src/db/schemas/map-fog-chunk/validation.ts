import { z } from 'zod';

import { fogStateSchema } from '../enums/validation';

export const mapFogChunkSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  state: fogStateSchema,
  version: z.number().int().positive(),
});

export type MapFogChunk = z.infer<typeof mapFogChunkSchema>;

export const mapFogChunkListSchema = z.object({
  mapId: z.string().min(1),
});

export const mapFogChunkUpsertSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  state: fogStateSchema,
  version: z.number().int().positive().optional(),
});

export const mapFogChunkDeleteSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
});

export type MapFogChunkList = z.infer<typeof mapFogChunkListSchema>;
export type MapFogChunkUpsert = z.infer<typeof mapFogChunkUpsertSchema>;
export type MapFogChunkDelete = z.infer<typeof mapFogChunkDeleteSchema>;
