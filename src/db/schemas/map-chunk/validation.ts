import { z } from 'zod';

export const mapChunkSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  layer: z.string().min(1),
  tiles: z.record(z.string(), z.unknown()),
  version: z.number().int().positive(),
});

export type MapChunk = z.infer<typeof mapChunkSchema>;

export const mapChunkListSchema = z.object({
  mapId: z.string().min(1),
});

export const mapChunkUpsertSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  layer: z.string().min(1),
  tiles: z.record(z.string(), z.unknown()),
  version: z.number().int().positive().optional(),
});

export const mapChunkDeleteSchema = z.object({
  mapId: z.string().min(1),
  chunkX: z.number().int(),
  chunkY: z.number().int(),
  layer: z.string().min(1),
});

export type MapChunkList = z.infer<typeof mapChunkListSchema>;
export type MapChunkUpsert = z.infer<typeof mapChunkUpsertSchema>;
export type MapChunkDelete = z.infer<typeof mapChunkDeleteSchema>;
