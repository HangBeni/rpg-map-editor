import z from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';
import { MAX_KEYED_REFRESH_IDS } from '@/utils/refetch-channels';

import { noteVisibilitySchema } from '../enums/validation';

export const noteVisibilityRulesSchema = z.object({
  userIds: z.array(z.string().min(1)).default([]),
});

export type NoteVisibilityRules = z.infer<typeof noteVisibilityRulesSchema>;

export const noteContentSchema = z.object({
  text: z.string().max(1000).default(''),
});

export type NoteContent = z.infer<typeof noteContentSchema>;

export const noteSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  ownerId: z.string().min(1),
  visibility: noteVisibilitySchema,
  visibilityRules: noteVisibilityRulesSchema,
  content: noteContentSchema,
  posX: z.number().int(),
  posY: z.number().int(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Note = z.infer<typeof noteSchema>;

export const noteListSchema = z.object({
  mapId: z.string().min(1),
  ids: z.array(z.string().min(1)).min(1).max(MAX_KEYED_REFRESH_IDS).optional(),
});

export const noteGetForMapSchema = noteListSchema.extend({
  id: z.string().min(1),
});

export const noteTextInputSchema = z
  .string()
  .max(1000)
  .refine((value) => !!value.trim(), 'Value is required');

export const noteInsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  visibility: noteVisibilitySchema.default('gm_only'),
  visibilityRules: noteVisibilityRulesSchema.default({ userIds: [] }),
  content: z.object({
    text: noteTextInputSchema,
  }),
  posX: z
    .number()
    .int()
    .min(-MAX_CELL_COORDINATE)
    .max(MAX_CELL_COORDINATE)
    .default(0),
  posY: z
    .number()
    .int()
    .min(-MAX_CELL_COORDINATE)
    .max(MAX_CELL_COORDINATE)
    .default(0),
});

export const noteUpdateSchema = z.object({
  id: z.string().min(1),
  visibility: noteVisibilitySchema.optional(),
  visibilityRules: noteVisibilityRulesSchema.optional(),
  content: z
    .object({
      text: noteTextInputSchema,
    })
    .optional(),
});

export const noteUpdateInputSchema = z.object({
  id: z.string().min(1),
  data: noteUpdateSchema.omit({ id: true }),
});

export const noteDeleteSchema = z.object({
  id: z.string().min(1),
});

export type NoteList = z.infer<typeof noteListSchema>;
export type NoteGetForMap = z.infer<typeof noteGetForMapSchema>;
export type NoteInsert = z.infer<typeof noteInsertSchema>;
export type NoteUpdate = z.infer<typeof noteUpdateSchema>;
export type NoteDelete = z.infer<typeof noteDeleteSchema>;
