import { i18n } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import z from 'zod';

import { MAX_TOKEN_GRID_SIZE } from '@/utils/map-grid';

export const tokenTemplateTypes = [
  'character',
  'npc',
  'monster',
  'neutral',
] as const;

export function getTokenTemplateLabel(type: string) {
  return i18n._(getTokenTemplateMessage(type));
}

export function getTokenTemplateMessage(type: string) {
  switch (type as (typeof tokenTemplateTypes)[number]) {
    case 'character':
      return msg`Character`;
    case 'npc':
      return msg`NPC`;
    case 'monster':
      return msg`Monster`;
    case 'neutral':
      return msg`Neutral`;
    default:
      return msg`Uncategorized`;
  }
}

export function getMovementLabel(unit: TokenTemplateMetadata['movementUnit']) {
  return unit === 'ft' ? t`Movement (ft)` : t`Movement`;
}

export const tokenTemplateTypeSchema = z.enum(tokenTemplateTypes);
export const tokenMovementUnitSchema = z.literal('ft').optional();
export const tokenGridSizeSchema = z
  .number()
  .int()
  .min(1)
  .max(MAX_TOKEN_GRID_SIZE);

export const tokenTemplateInventoryItemSchema = z.object({
  id: z.string().min(1),
  iconAssetId: z.string().min(1).nullish(),
  name: z.string().default(''),
  quantity: z.number().int().nonnegative().default(1),
  notes: z.string().default(''),
  order: z.number().int().nonnegative().default(0),
});

export const tokenTemplateAbilitySchema = z.object({
  id: z.string().min(1),
  name: z.string().default(''),
  description: z.string().default(''),
  bonus: z.string().default(''),
  order: z.number().int().nonnegative().default(0),
});

export const tokenTemplateCustomGroupItemSchema = z.object({
  id: z.string().min(1),
  key: z.string().default(''),
  value: z.string().default(''),
  order: z.number().int().nonnegative().default(0),
});

export const tokenTemplateCustomGroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().default(''),
  items: z.array(tokenTemplateCustomGroupItemSchema).default([]),
  order: z.number().int().nonnegative().default(0),
});

export const tokenTemplateExtrasSchema = z.object({
  notes: z.string().default(''),
  tags: z.array(z.string()).default([]),
});

export const tokenTemplateMetadataSchema = z
  .looseObject({
    type: tokenTemplateTypeSchema.default('character'),
    stepCount: z.number().int().nonnegative().nullish(),
    movementUnit: tokenMovementUnitSchema,
    iconPreset: z.string().default('swords'),
    iconAssetId: z.string().min(1).nullish(),
    description: z.string().nullish(),
    gridSize: tokenGridSizeSchema.default(1),
    inventory: z.array(tokenTemplateInventoryItemSchema).default([]),
    abilities: z.array(tokenTemplateAbilitySchema).default([]),
    customGroups: z.array(tokenTemplateCustomGroupSchema).default([]),
    extras: tokenTemplateExtrasSchema.default({
      notes: '',
      tags: [],
    }),
  })
  .default(createDefaultTokenTemplateMetadata);

export function normalizeTokenTemplateMetadata(
  metadata: unknown
): TokenTemplateMetadata {
  const parsed = tokenTemplateMetadataSchema.parse(metadata ?? {});
  return {
    ...parsed,
    inventory: normalizeOrderedCollection(parsed.inventory),
    abilities: normalizeOrderedCollection(parsed.abilities),
    customGroups: normalizeOrderedCollection(parsed.customGroups).map(
      (group) => ({
        ...group,
        items: normalizeOrderedCollection(group.items),
      })
    ),
  };
}

function normalizeOrderedCollection<T extends { order: number }>(items: T[]) {
  return [...items]
    .sort((first, second) => first.order - second.order)
    .map((item, order) => ({ ...item, order }));
}

export function createDefaultTokenTemplateMetadata(): TokenTemplateMetadata {
  return tokenTemplateMetadataSchema.parse({});
}

export type TokenTemplateMetadata = z.infer<typeof tokenTemplateMetadataSchema>;
export type TokenTemplateInventoryItem = z.infer<
  typeof tokenTemplateInventoryItemSchema
>;
export type TokenTemplateAbility = z.infer<typeof tokenTemplateAbilitySchema>;
export type TokenTemplateCustomGroup = z.infer<
  typeof tokenTemplateCustomGroupSchema
>;
export type TokenTemplateCustomGroupItem = z.infer<
  typeof tokenTemplateCustomGroupItemSchema
>;
