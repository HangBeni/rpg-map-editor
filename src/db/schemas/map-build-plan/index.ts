import {
  integer,
  jsonb,
  pgTable,
  doublePrecision,
  text,
} from 'drizzle-orm/pg-core';

import { map } from '@/db/schemas/map';

import type { BuildPiece, BuildRegion } from './validation';

export const mapBuildPlan = pgTable('map_build_plan', {
  mapId: text()
    .primaryKey()
    .references(() => map.id, { onDelete: 'cascade' }),
  version: integer().notNull().default(1),
  scale: doublePrecision(),
  regions: jsonb().$type<BuildRegion[]>().notNull().default([]),
  pieces: jsonb().$type<BuildPiece[]>().notNull().default([]),
});
