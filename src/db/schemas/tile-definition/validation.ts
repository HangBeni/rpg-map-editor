import { t } from '@lingui/core/macro';
import { z } from 'zod';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

const tileCharacterSchema = z
  .string()
  .refine((value) => Array.from(value).length === 1 && !/\p{Cc}/u.test(value));
const tileColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const tileSizeSchema = z.number().int().min(1).max(10);

export const tileRegionSchema = z
  .object({
    x: z.number().int().min(0).max(9),
    y: z.number().int().min(0).max(9),
    width: tileSizeSchema,
    height: tileSizeSchema,
  })
  .refine((region) => region.x < region.width && region.y < region.height);

export const tileAppearanceSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('character'),
    character: tileCharacterSchema,
    name: z.string().min(1),
    category: z.string().min(1),
    color: tileColorSchema,
  }),
  z.object({
    kind: z.literal('texture'),
    assetId: z.string().min(1),
    width: tileSizeSchema.optional(),
    height: tileSizeSchema.optional(),
    region: tileRegionSchema.optional(),
    rotation: z
      .union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])
      .optional(),
    name: z.string().min(1),
    category: z.string().min(1),
    color: tileColorSchema,
  }),
]);

export const tileDefinitionInsertSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    character: tileCharacterSchema.optional(),
    assetId: z.string().min(1).optional(),
    category: z.string().trim().min(1).max(32),
    color: tileColorSchema,
  })
  .refine((value) => value.character || value.assetId, {
    error: () => t`Provide a character or a texture`,
  });

export const tileDefinitionUpdateSchema = tileDefinitionInsertSchema.safeExtend(
  {
    id: z.string().min(1),
  }
);

export const tileDefinitionFormSchema = z
  .object({
    ...tileDefinitionInsertSchema.shape,
    character: tileCharacterSchema.or(z.literal('')),
    assetId: z.string().min(1).nullable(),
    previewUrl: z.string().nullable(),
    previewFile: z.file().optional(),
  })
  .refine((value) => value.character || value.assetId, {
    path: ['character'],
    error: () => t`Provide a character or a texture`,
  });

export const tileDefinitionDeleteSchema = z.object({
  id: z.string().min(1),
});

export const tileShareInputSchema = z.object({
  tileId: z.string().min(1),
});

export const tileSetAccessInputSchema = tileShareInputSchema.extend({
  userIds: z.array(z.string().min(1)),
});

export const tileDefinitionSchema = z.object({
  id: z.string(),
  name: z.string(),
  character: tileCharacterSchema.nullable(),
  assetId: z.string().nullable(),
  width: tileSizeSchema,
  height: tileSizeSchema,
  category: z.string(),
  color: tileColorSchema,
  previewUrl: z.string().nullable(),
  isComplex: z.boolean(),
  createdBy: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const tileStrokeChangeSchema = z.object({
  x: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  y: z.number().int().min(-MAX_CELL_COORDINATE).max(MAX_CELL_COORDINATE),
  expected: z.json().nullable(),
  next: z.json().nullable(),
});

export const tileStrokeSchema = z.object({
  mapId: z.string().min(1),
  changes: z
    .array(tileStrokeChangeSchema)
    .min(1)
    .max(512)
    .refine(
      (changes) =>
        new Set(changes.map(({ x, y }) => `${x}:${y}`)).size === changes.length,
      'A stroke cannot change a cell more than once'
    ),
});

export type TileAppearance = z.infer<typeof tileAppearanceSchema>;
export type TileDefinition = z.infer<typeof tileDefinitionSchema>;
export type TileDefinitionInsert = z.infer<typeof tileDefinitionInsertSchema>;
export type TileDefinitionUpdate = z.infer<typeof tileDefinitionUpdateSchema>;
export type TileStrokeChange = z.infer<typeof tileStrokeChangeSchema>;
export type TileStroke = z.infer<typeof tileStrokeSchema>;

export const complexTileSchema = z.object({
  name: z.string().trim().min(1).max(40),
  category: z.string().trim().min(1).max(32),
  layers: z
    .array(
      z
        .object({
          x: z.number().int().min(0).max(9),
          y: z.number().int().min(0).max(9),
          width: tileSizeSchema,
          height: tileSizeSchema,
          rotation: z
            .union([
              z.literal(0),
              z.literal(90),
              z.literal(180),
              z.literal(270),
            ])
            .default(0),
        })
        .refine(
          (layer) =>
            layer.x + layer.width <= 10 && layer.y + layer.height <= 10,
          {
            error: () => t`Layer dimensions must fit within a 10x10 grid`,
          }
        )
    )
    .min(1)
    .max(30),
});

export type ComplexTileLayer = z.infer<
  typeof complexTileSchema
>['layers'][number];

export const complexTileFormSchema = complexTileSchema.extend({
  layers: complexTileSchema.shape.layers.element
    .safeExtend({
      rotation: complexTileSchema.shape.layers.element.shape.rotation.unwrap(),
      id: z.string(),
      file: z.file(),
      url: z.string(),
    })
    .array()
    .min(1)
    .max(30),
});
