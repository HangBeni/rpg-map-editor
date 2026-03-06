import {
  bigserial,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import { z } from 'zod';

import { map } from '@/db/schemas/map';

export const mapEventLog = pgTable(
  'map_event_log',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    mapId: text('map_id')
      .notNull()
      .references(() => map.id, { onDelete: 'cascade' }),
    eventType: text('event_type').notNull(),
    payload: jsonb('payload')
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('map_event_log_map_id_idx').on(table.mapId)]
);

export const mapEventLogSchema = z.object({
  id: z.number().int(),
  mapId: z.string().min(1),
  eventType: z.string().min(1),
  payload: z.record(z.string(), z.unknown()),
  createdAt: z.date(),
});

export type MapEventLog = z.infer<typeof mapEventLogSchema>;

export const mapEventLogListSchema = z.object({
  mapId: z.string().min(1),
  limit: z.number().int().positive().max(500).optional(),
});

export const mapEventLogInsertSchema = z.object({
  mapId: z.string().min(1),
  eventType: z.string().min(1),
  payload: z.record(z.string(), z.unknown()).optional(),
});

export const mapEventLogDeleteSchema = z.object({
  id: z.number().int().positive(),
});
