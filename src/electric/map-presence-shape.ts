import { snakeCamelMapper } from '@electric-sql/client';
import { z } from 'zod';

import { mapPresenceSchema } from '@/db/schemas/map-presence/validation';

import type { ElectricShapeDefinition } from './proxy';

export const electricMapPresenceSchema = mapPresenceSchema.extend({
  lastSeenAt: z.coerce.date<Date>(),
});

export const mapPresenceColumnMapper = snakeCamelMapper();

export const mapPresenceParser = {
  timestamp: (value: string) => new Date(value),
  timestamptz: (value: string) => new Date(value),
};

const mapPresenceColumns = [
  'map_id',
  'user_id',
  'connection_id',
  'username',
  'last_seen_at',
] as const;

export function getMapPresenceShapeDefinition(
  mapId: string
): ElectricShapeDefinition {
  return {
    table: 'map_presence',
    columns: mapPresenceColumns,
    queryableColumns: mapPresenceColumns,
    where: 'map_id = $1',
    params: { '1': mapId },
  };
}
