import z from 'zod';

import { noteVisibilitySchema } from '../enums/validation';

export const noteSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  ownerId: z.string().min(1),
  visibility: noteVisibilitySchema,
  visibilityRules: z.record(z.string(), z.unknown()),
  content: z.record(z.string(), z.unknown()),
  posX: z.number().int(),
  posY: z.number().int(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Note = z.infer<typeof noteSchema>;

export const noteListSchema = z.object({
  mapId: z.string().min(1),
});

export const noteUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  visibility: noteVisibilitySchema.default('gm_only'),
  visibilityRules: z.record(z.string(), z.unknown()).default({}),
  content: z.record(z.string(), z.unknown()).default({}),
  posX: z.number().int().default(0),
  posY: z.number().int().default(0),
});

export const noteDeleteSchema = z.object({
  id: z.string().min(1),
});

export const noteInsertSchema = noteUpsertSchema;
export const noteUpdateSchema = noteUpsertSchema.required({ id: true });

export type NoteList = z.infer<typeof noteListSchema>;
export type NoteUpsert = z.infer<typeof noteUpsertSchema>;
export type NoteDelete = z.infer<typeof noteDeleteSchema>;
