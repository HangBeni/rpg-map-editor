import { z } from 'zod';

export const mapSchema = z.object({
  id: z.string().min(1),
  ownerId: z.string().min(1),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Map = z.infer<typeof mapSchema>;

export const mapInsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  chunkSize: z.number().int().positive(),
});

export const mapUpdateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  chunkSize: z.number().int().positive().optional(),
});

export const mapDeleteSchema = z.object({
  id: z.string().min(1),
});
