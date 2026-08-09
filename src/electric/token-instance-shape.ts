import { snakeCamelMapper } from '@electric-sql/client';
import { z } from 'zod';

import { tokenInstanceSchema } from '@/db/schemas/token-instance/validation';

import type { ElectricShapeDefinition } from './proxy';

const electricTimestampSchema = z.preprocess(
  (value) => (typeof value === 'string' ? new Date(value) : value),
  z.date()
);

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

const tokenInstanceAccessPredicate = `
map_id = $1
AND (
  map_id IN (
    SELECT id FROM map
    WHERE owner_id = $2
  )
  OR (
    visibility::text = 'public'
    AND (
      map_id IN (
        SELECT id FROM map
        WHERE public = true
      )
      OR map_id IN (
        SELECT map_id FROM map_member
        WHERE user_id = $2
      )
    )
  )
  OR (
    visibility::text = 'gm_only'
    AND map_id IN (
      SELECT map_id FROM map_member
      WHERE user_id = $2
        AND role::text = 'gm'
    )
  )
)
`.trim();

export function getTokenInstanceShapeDefinition(
  mapId: string,
  userId: string
): ElectricShapeDefinition {
  return {
    table: 'token_instance',
    columns: tokenInstanceColumns,
    queryableColumns: tokenInstanceColumns,
    where: tokenInstanceAccessPredicate,
    params: { '1': mapId, '2': userId },
  };
}
