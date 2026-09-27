import { z } from 'zod';

import { mapRoleSchema } from '../enums/validation';
import { mapChunkSchema } from '../map-chunk/validation';

export const mapSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  minX: z.number().int(),
  minY: z.number().int(),
  initialWidth: z.number().int().positive(),
  initialHeight: z.number().int().positive(),
  backgroundX: z.number().int(),
  backgroundY: z.number().int(),
  backgroundWidth: z.number().int().positive(),
  backgroundHeight: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  public: z.stringbool().default(false).nonoptional(),
  backgroundAssetId: z.string().min(1).nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const mapWithChunksSchema = mapSchema.extend({
  accessRole: mapRoleSchema,
  backgroundUrl: z.url().trim().optional(),
  chunks: z.array(mapChunkSchema.omit({ mapId: true })),
});
export const mapInsertSchema = z.object({
  name: z.string().min(1),
  public: z.coerce.boolean<boolean>().default(false).nonoptional(),
});

export const mapDeleteSchema = z.object({
  id: z.string().min(1),
});

export function getDefaultMapValues(): MapInsert {
  return {
    name: '',
    public: false,
  };
}

export type MapWithChunks = z.infer<typeof mapWithChunksSchema>;
export type MapInsert = z.infer<typeof mapInsertSchema>;
export type MapDelete = z.infer<typeof mapDeleteSchema>;
export type MapMeta = z.infer<typeof mapSchema>;
export type MapListItem = MapMeta & { isOwner: boolean; isUnread: boolean };
