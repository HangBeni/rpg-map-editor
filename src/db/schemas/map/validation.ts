import { z } from 'zod';

import { mapRoleSchema } from '../enums/validation';
import { mapChunkSchema } from '../map-chunk/validation';

export const mapSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  public: z.stringbool().default(false).nonoptional(),
  backgroundAssetId: z.string().min(1).nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const mapWithChunksSchema = mapSchema.extend({
  accessRole: mapRoleSchema,
  backgroundUrl: z.string().trim().url().optional(),
  chunks: z.array(mapChunkSchema.omit({ mapId: true })),
});
export const mapInsertSchema = z.object({
  name: z.string().min(1),
  size: z.literal(['S', 'M', 'L']).default('M').nonoptional(),
});

export const mapDeleteSchema = z.object({
  id: z.string().min(1),
});

export function getDefaultMapValues(): MapInsert {
  return {
    name: '',
    size: 'M',
  };
}

export type MapWithChunks = z.infer<typeof mapWithChunksSchema>;
export type MapInsert = z.infer<typeof mapInsertSchema>;
export type MapDelete = z.infer<typeof mapDeleteSchema>;
export type MapMeta = z.infer<typeof mapSchema>;
