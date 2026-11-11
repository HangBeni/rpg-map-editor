import { t } from '@lingui/core/macro';
import { z } from 'zod';

import {
  fogTilesSchema,
  MAX_FOG_TILES,
} from '@/db/schemas/map-fog-group/validation';
import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

export const MAX_BUILD_REGION_CELLS = MAX_FOG_TILES;
export const MAX_BUILD_REGIONS = 2000;

const coordinate = z
  .number()
  .int()
  .min(-MAX_CELL_COORDINATE)
  .max(MAX_CELL_COORDINATE);
export const buildRegionSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().trim().min(1).max(100),
    disposition: z.enum(['included', 'excluded', 'review']).default('review'),
    shape: z.enum(['box', 'flat', 'area', 'outline']),
    x: coordinate,
    y: coordinate,
    width: z.number().int().positive().max(10000),
    length: z.number().int().positive().max(10000),
    height: z.number().positive().max(100000).nullable(),
    cells: fogTilesSchema,
    reason: z.string().max(200),
    source: z.string().nullable(),
  })
  .refine(
    (r) =>
      r.disposition !== 'included' ||
      !['outline', 'area'].includes(r.shape) ||
      r.cells.length > 0,
    {
      error: () => t`An outline needs occupied cells`,
    }
  )
  .refine(
    (r) =>
      r.x + r.width <= MAX_CELL_COORDINATE + 1 &&
      r.y + r.length <= MAX_CELL_COORDINATE + 1,
    { error: () => t`Region exceeds map coordinate limits` }
  );
export type BuildRegion = z.infer<typeof buildRegionSchema>;

export const buildPieceSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  assetId: z.string().min(1),
  x: coordinate,
  y: coordinate,
  width: z.number().int().positive().max(100).default(1),
  length: z.number().int().positive().max(100).default(1),
  rotation: z.number().min(0).max(360).default(0),
  scale: z.number().min(0.01).max(100).default(1),
  fillsX: z.boolean().optional(),
  fillsY: z.boolean().optional(),
});
export type BuildPiece = z.infer<typeof buildPieceSchema>;

export const buildPlanInputSchema = z.object({ mapId: z.string().min(1) });
export const suggestBuildPlanSchema = buildPlanInputSchema;
export const saveBuildPlanSchema = buildPlanInputSchema
  .extend({
    expectedVersion: z.number().int().nonnegative(),
    scale: z.number().positive().max(10000).nullable(),
    regions: z.array(buildRegionSchema).max(MAX_BUILD_REGIONS),
    pieces: z.array(buildPieceSchema).max(100).default([]),
  })
  .refine((v) => new Set(v.regions.map((r) => r.id)).size === v.regions.length)
  .refine((v) => new Set(v.pieces.map((p) => p.id)).size === v.pieces.length)
  .refine((v) => JSON.stringify(v).length <= 2_000_000, {
    error: () => t`Build plan is too large`,
  });
