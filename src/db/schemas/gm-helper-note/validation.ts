import { t } from '@lingui/core/macro';
import { z } from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

const mapId = z.string().min(1);
const noteId = z.string().min(1);
const coordinate = z
  .number()
  .int()
  .min(-MAX_CELL_COORDINATE)
  .max(MAX_CELL_COORDINATE);

export const gmHelperNoteKindSchema = z.enum(['text', 'image', 'audio']);
export const gmHelperNoteSchema = z.object({
  id: noteId,
  mapId,
  createdBy: z.string().min(1),
  name: z.string().min(1).max(120),
  description: z.string().max(2000).nullable(),
  kind: gmHelperNoteKindSchema,
  textBody: z
    .string()
    .max(50000, { error: () => t`Too long context to show players` })
    .nullable(),
  assetId: z.string().min(1).nullable(),
  altText: z.string().max(300).nullable(),
  posX: coordinate,
  posY: coordinate,
  revision: z.number().int().positive(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

const contentFields = {
  textBody: z
    .string()
    .max(50000, { error: () => t`Too long context to show players` })
    .refine((value) => !!value.trim(), { error: () => t`Value is required` })
    .nullable()
    .optional(),
  assetId: z.string().min(1).nullable().optional(),
  altText: z.string().trim().max(300).nullable().optional(),
};

export const gmHelperNoteCreateSchema = z
  .object({
    mapId,
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).nullable().default(null),
    kind: gmHelperNoteKindSchema,
    ...contentFields,
    posX: coordinate,
    posY: coordinate,
  })
  .superRefine((value, context) => {
    if (
      value.kind === 'text' &&
      (!value.textBody || value.assetId || value.altText != null)
    )
      context.addIssue({
        code: 'custom',
        message: 'Text notes need text only',
      });
    if (value.kind === 'image' && (!value.assetId || value.textBody))
      context.addIssue({
        code: 'custom',
        message: 'Image notes need an image only',
      });
    if (
      value.kind === 'audio' &&
      (!value.assetId || value.textBody || value.altText != null)
    )
      context.addIssue({
        code: 'custom',
        message: 'Audio notes need audio only',
      });
  });

export const gmHelperNoteUpdateSchema = z.object({
  id: noteId,
  expectedRevision: z.number().int().positive(),
  data: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      description: z.string().trim().max(2000).nullable().optional(),
      ...contentFields,
      posX: coordinate.optional(),
      posY: coordinate.optional(),
    })
    .refine((value) => Object.keys(value).length > 0, 'Nothing to update'),
});

export const gmHelperNoteDeleteSchema = z.object({
  id: noteId,
  expectedRevision: z.number().int().positive(),
});

export const gmHelperNoteListSchema = z.object({ mapId });
export const gmHelperNoteMediaSchema = z.object({ id: noteId });

export type GmHelperNote = z.infer<typeof gmHelperNoteSchema>;
export type GmHelperNoteCreate = z.infer<typeof gmHelperNoteCreateSchema>;
export type GmHelperNoteUpdate = z.infer<typeof gmHelperNoteUpdateSchema>;

export const gmHelperNoteFormSchema = gmHelperNoteSchema
  .pick({
    name: true,
    description: true,
    kind: true,
    textBody: true,
    altText: true,
    assetId: true,
  })
  .extend({
    name: gmHelperNoteCreateSchema.shape.name,
    description: gmHelperNoteSchema.shape.description.unwrap(),
    textBody: gmHelperNoteSchema.shape.textBody.unwrap(),
    altText: gmHelperNoteSchema.shape.altText.unwrap(),
    file: z.file().nullable(),
  })
  .superRefine((value, context) => {
    if (value.kind === 'text' && !value.textBody?.trim())
      context.addIssue({
        code: 'custom',
        path: ['textBody'],
        message: t`Value is required`,
      });
    if (value.kind !== 'text' && !value.file && !value.assetId)
      context.addIssue({
        code: 'custom',
        path: ['file'],
        message: t`Choose an image or audio file first.`,
      });
  });
