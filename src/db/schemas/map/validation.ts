import { z } from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

import { mapRoleSchema } from '../enums/validation';
import { mapChunkSchema } from '../map-chunk/validation';
import { mapFogGroupSchema } from '../map-fog-group/validation';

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
  fogGroups: z.array(mapFogGroupSchema).default([]),
  kind: z.enum(['saved', 'play']),
  accessRole: mapRoleSchema,
  backgroundUrl: z.url().trim().optional(),
  chunks: z.array(mapChunkSchema.omit({ mapId: true })),
  tileAssetUrls: z.record(z.string(), z.string()).optional(),
});
export const mapInsertSchema = z.object({
  name: z.string().min(1),
  public: z.coerce.boolean<boolean>().default(false).nonoptional(),
});

export const mapIdInputSchema = z.string().min(1);

export const mapChunksInputSchema = z
  .object({
    mapId: mapIdInputSchema,
    minX: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
    minY: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
    maxX: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
    maxY: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  })
  .refine(
    (range) =>
      range.maxX >= range.minX &&
      range.maxY >= range.minY &&
      range.maxX - range.minX < 128 &&
      range.maxY - range.minY < 128,
    'Chunk range must be ordered and smaller than 128 by 128.'
  );

export const getMapByIdInputSchema = z.union([
  mapIdInputSchema.nullish().transform((id) => ({
    id,
    includeChunks: true,
    forPreview: false,
    minX: undefined,
    maxX: undefined,
    minY: undefined,
    maxY: undefined,
  })),
  z.object({
    id: mapIdInputSchema,
    includeChunks: z.boolean().default(true),
    forPreview: z.boolean().default(false),
    minX: z
      .number()
      .int()
      .min(-MAX_CELL_COORDINATE)
      .max(MAX_CELL_COORDINATE)
      .optional(),
    maxX: z
      .number()
      .int()
      .min(-MAX_CELL_COORDINATE)
      .max(MAX_CELL_COORDINATE)
      .optional(),
    minY: z
      .number()
      .int()
      .min(-MAX_CELL_COORDINATE)
      .max(MAX_CELL_COORDINATE)
      .optional(),
    maxY: z
      .number()
      .int()
      .min(-MAX_CELL_COORDINATE)
      .max(MAX_CELL_COORDINATE)
      .optional(),
  }),
]);

export const setMapBackgroundInputSchema = z.object({
  mapId: mapIdInputSchema,
  assetId: z.string().min(1).nullable().optional(),
});

export const setMapNameInputSchema = z.object({
  mapId: mapIdInputSchema,
  name: z.string().trim().min(1).max(200),
});

export const setMapBoundsInputSchema = z
  .object({
    mapId: mapIdInputSchema,
    minX: z.number().int().min(-MAX_CELL_COORDINATE),
    minY: z.number().int().min(-MAX_CELL_COORDINATE),
    width: z
      .number()
      .int()
      .positive()
      .max(MAX_CELL_COORDINATE * 2),
    height: z
      .number()
      .int()
      .positive()
      .max(MAX_CELL_COORDINATE * 2),
  })
  .refine(
    (value) =>
      value.minX + value.width <= MAX_CELL_COORDINATE &&
      value.minY + value.height <= MAX_CELL_COORDINATE,
    'Bounds exceed the supported coordinate range'
  );

export const mapShareInputSchema = z.object({
  mapId: mapIdInputSchema,
  role: z.enum(['viewer', 'player', 'gm']).default('viewer'),
  userIds: z.array(z.string().min(1)).min(1).max(100),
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
