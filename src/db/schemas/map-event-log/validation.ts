import { z } from 'zod';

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
