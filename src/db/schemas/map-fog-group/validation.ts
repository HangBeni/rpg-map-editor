import { z } from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

export const MAX_FOG_TILES = 10000;
const coordinateKey = z
  .string()
  .regex(/^-?\d+:-?\d+$/)
  .refine(
    (key) =>
      key
        .split(':')
        .every(
          (part) =>
            Number.isSafeInteger(Number(part)) &&
            Math.abs(Number(part)) <= MAX_CELL_COORDINATE
        ) && key.split(':').map(Number).join(':') === key
  );
export const fogTilesSchema = z
  .array(coordinateKey)
  .max(MAX_FOG_TILES, 'A fog group can contain at most 10,000 cells.')
  .refine(
    (tiles) => new Set(tiles).size === tiles.length,
    'Fog cells must be unique.'
  );
export const mapFogGroupSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  tiles: fogTilesSchema,
  revealed: z.boolean(),
  version: z.number().int().positive(),
});
export const saveFogGroupSchema = mapFogGroupSchema
  .pick({ mapId: true, name: true, tiles: true })
  .extend({
    id: z.string().min(1).optional(),
    expectedVersion: z.number().int().positive().optional(),
  })
  .refine(
    (value) => !!value.id === !!value.expectedVersion,
    'Existing groups require a version.'
  );
export const fogGroupVersionSchema = mapFogGroupSchema
  .pick({ mapId: true, id: true })
  .extend({
    expectedVersion: z.number().int().positive(),
  });
export const revealFogGroupSchema = fogGroupVersionSchema.extend({
  revealed: z.boolean(),
});
export type MapFogGroup = z.infer<typeof mapFogGroupSchema>;
