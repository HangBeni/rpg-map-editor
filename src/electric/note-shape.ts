import { snakeCamelMapper } from '@electric-sql/client';
import { z } from 'zod';

import type { MapRole } from '@/db/schemas/enums/validation';
import { noteSchema } from '@/db/schemas/note/validation';
import { noteVisibilitySqlPredicates } from '@/utils/note-visibility';

import type { ElectricShapeDefinition } from './proxy';

const electricTimestampSchema = z.coerce.date<Date>();

export const electricNoteSchema = noteSchema.extend({
  createdAt: electricTimestampSchema,
  updatedAt: electricTimestampSchema,
});

export type ElectricNote = z.output<typeof electricNoteSchema>;

export const noteColumnMapper = snakeCamelMapper();

export const noteParser = {
  timestamp: (value: string) => new Date(value),
  timestamptz: (value: string) => new Date(value),
};

const noteColumns = [
  'id',
  'map_id',
  'owner_id',
  'visibility',
  'visibility_rules',
  'content',
  'pos_x',
  'pos_y',
  'created_at',
  'updated_at',
] as const;

// `visibility_user_ids` is a denormalized copy of `visibility_rules.userIds`
// used only to filter the shape server-side (Electric supports `= ANY` on
// arrays but not JSONB). It is queryable but intentionally NOT returned to
// clients, which filter with the JSONB `visibility_rules` instead.
const noteQueryableColumns = [...noteColumns, 'visibility_user_ids'] as const;

export function getNoteShapeDefinition(
  mapId: string,
  accessRole: MapRole,
  userId: string
): ElectricShapeDefinition {
  const where = noteVisibilitySqlPredicates[accessRole];
  const params: Record<string, string> = { '1': mapId };
  if (where.includes('$2')) {
    params['2'] = userId;
  }

  return {
    table: 'note',
    columns: noteColumns,
    queryableColumns: noteQueryableColumns,
    where,
    params,
  };
}
