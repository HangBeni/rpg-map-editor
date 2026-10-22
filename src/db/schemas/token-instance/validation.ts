import { t } from '@lingui/core/macro';
import z from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

import { assetSchema } from '../asset/validation';
import { tokenVisibilitySchema } from '../enums/validation';
import {
  tokenGridSizeSchema,
  tokenTemplateMetadataSchema,
} from '../token-template/metadata/validation';
import {
  parseTokenTemplateMetadata,
  tokenTemplateMetadataFormSchema,
} from '../token-template/validation';

export const tokenInstanceSchema = z.object({
  id: z.string().min(1),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().nullable(),
  posX: z.number().int(),
  posY: z.number().int(),
  rotation: z.number().int(),
  visibility: tokenVisibilitySchema,
  ownerId: z.string().min(1).nullable(),
  modifiedBy: z.string().min(1).nullable(),
  version: z.number().int().positive(),
  metadata: z.record(z.string(), z.unknown()),
  iconAsset: assetSchema.nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type TokenInstance = z.infer<typeof tokenInstanceSchema>;

export const tokenInstanceListSchema = z.object({
  mapId: z.string().min(1),
});

export const tokenInstanceMapListSchema = tokenInstanceListSchema.extend({
  forPreview: z.boolean().optional(),
});

export const tokenInstanceUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().nullable().optional(),
  posX: z.number().int().default(0),
  posY: z.number().int().default(0),
  rotation: z.number().int().default(0),
  visibility: tokenVisibilitySchema.default('public'),
  version: z.number().int().positive().optional(),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const tokenInstanceUpdateInputSchema = z.object({
  id: z.string().min(1),
  posX: z.number().int().optional(),
  posY: z.number().int().optional(),
});

export const tokenInstanceDeleteSchema = z.object({
  id: z.string().min(1),
  expectedVersion: z.number().int().positive(),
});

export const tokenPlaceSchema = z.object({
  id: z.string().min(1).optional(),
  mapId: z.string().min(1),
  templateId: z.string().min(1),
  posX: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  posY: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
});

export const tokenMoveManySchema = z.object({
  mapId: z.string().min(1),
  tokens: z
    .array(
      z.object({
        id: z.string().min(1),
        expectedVersion: z.number().int().positive(),
        posX: z
          .number()
          .int()
          .min(-MAX_CELL_COORDINATE)
          .max(MAX_CELL_COORDINATE),
        posY: z
          .number()
          .int()
          .min(-MAX_CELL_COORDINATE)
          .max(MAX_CELL_COORDINATE),
      })
    )
    .min(1)
    .max(1000)
    .refine(
      (tokens) =>
        new Set(tokens.map((token) => token.id)).size === tokens.length,
      { error: 'Duplicate token IDs' }
    ),
});

export const tokenEditSchema = z.object({
  id: z.string().min(1),
  templateId: z.string().min(1),
  nameOverride: z.string().trim().min(1).nullable(),
  posX: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  posY: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  rotation: z.number().int(),
  visibility: tokenVisibilitySchema,
  ownerId: tokenInstanceSchema.shape.ownerId.optional(),
  metadata: z.looseObject({
    gridSize: tokenGridSizeSchema.optional(),
    iconAssetId: z.string().min(1).nullish(),
    description: z.string().nullish(),
  }),
});

export const tokenPatchSchema = tokenEditSchema
  .partial()
  .extend({
    id: z.string().min(1),
    expectedVersion: z.number().int().positive(),
  })
  .refine(
    (token) =>
      Object.entries(token).some(
        ([key, value]) =>
          key !== 'id' && key !== 'expectedVersion' && value !== undefined
      ),
    { error: () => t`At least one token field must be changed` }
  );

export const placedTokenSchema = tokenInstanceSchema.extend({
  template: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullable(),
    metadata: tokenTemplateMetadataSchema,
    iconAsset: assetSchema.nullable(),
  }),
});

export const tokenInstanceInsertSchema = tokenInstanceUpsertSchema;
export const tokenInstanceUpdateSchema = tokenInstanceUpsertSchema.required({
  id: true,
});

export const editorFormSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  public: z.boolean(),
  iconAssetId: z.string().min(1).nullish(),
  metadata: tokenTemplateMetadataFormSchema,
  templateId: z.string().min(1),
  nameOverride: z.string(),
  visibility: tokenVisibilitySchema,
  ownerId: tokenInstanceSchema.shape.ownerId,
  metadataJson: z.string().superRefine((value, context) => {
    try {
      parseTokenTemplateMetadata(value);
    } catch {
      context.addIssue({
        code: 'custom',
        error: () => t`Enter a valid JSON object`,
      });
    }
  }),
});

export type TokenInstanceList = z.infer<typeof tokenInstanceListSchema>;
export type TokenInstanceUpsert = z.infer<typeof tokenInstanceUpsertSchema>;
export type TokenInstanceUpdateInput = z.infer<
  typeof tokenInstanceUpdateInputSchema
>;
export type TokenInstanceDelete = z.infer<typeof tokenInstanceDeleteSchema>;
export type TokenPlace = z.infer<typeof tokenPlaceSchema>;
export type TokenEdit = z.infer<typeof tokenEditSchema>;
export type TokenPatch = z.infer<typeof tokenPatchSchema>;
export type PlacedToken = z.infer<typeof placedTokenSchema>;
export type TokenInstanceEditorForm = z.infer<typeof editorFormSchema>;
