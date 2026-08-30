import { snakeCamelMapper } from '@electric-sql/client';
import { z } from 'zod';

import type { MapRole } from '@/db/schemas/enums/validation';
import { tokenInstanceSchema } from '@/db/schemas/token-instance/validation';

import type { ElectricShapeDefinition } from './proxy';

const electricTimestampSchema = z.coerce.date<Date>();

export const electricTokenInstanceSchema = tokenInstanceSchema.extend({
  createdAt: electricTimestampSchema,
  updatedAt: electricTimestampSchema,
});

export type ElectricTokenInstance = z.output<
  typeof electricTokenInstanceSchema
>;

export const tokenInstanceColumnMapper = snakeCamelMapper();

export const tokenInstanceParser = {
  timestamp: (value: string) => new Date(value),
  timestamptz: (value: string) => new Date(value),
};

const tokenInstanceColumns = [
  'id',
  'map_id',
  'template_id',
  'name_override',
  'pos_x',
  'pos_y',
  'rotation',
  'visibility',
  'owner_id',
  'modified_by',
  'version',
  'metadata',
  'created_at',
  'updated_at',
] as const;

const tokenInstanceAccessPredicates = {
  owner: 'map_id = $1',
  gm: "map_id = $1 AND visibility::text IN ('public', 'gm_only')",
  player: "map_id = $1 AND visibility::text = 'public'",
  viewer: "map_id = $1 AND visibility::text = 'public'",
} as const satisfies Record<MapRole, string>;

export function getTokenInstanceShapeDefinition(
  mapId: string,
  accessRole: MapRole
): ElectricShapeDefinition {
  return {
    table: 'token_instance',
    columns: tokenInstanceColumns,
    queryableColumns: tokenInstanceColumns,
    where: tokenInstanceAccessPredicates[accessRole],
    params: { '1': mapId },
  };
}
