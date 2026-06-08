import { t } from '@lingui/core/macro';
import { createSelectSchema } from 'drizzle-zod';
import z from 'zod';

import { assetSchema } from '../asset/validation';
import { tokenTemplate } from '.';

export const tokenTemplateTypes = [
  'character',
  'npc',
  'monster',
  'neutral',
] as const;

export const tokenTemplateTypeSchema = z.enum(tokenTemplateTypes);

export const tokenTemplateInventoryItemSchema = z.object({
  id: z.string().min(1),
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
  .object({
    type: tokenTemplateTypeSchema.default('character'),
    stepCount: z.number().int().nonnegative().nullish(),
    iconPreset: z.string().default('swords'),
    inventory: z.array(tokenTemplateInventoryItemSchema).default([]),
    abilities: z.array(tokenTemplateAbilitySchema).default([]),
    customGroups: z.array(tokenTemplateCustomGroupSchema).default([]),
    extras: tokenTemplateExtrasSchema.default({
      notes: '',
      tags: [],
    }),
  })
  .default({
    type: 'character',
    stepCount: 30,
    iconPreset: 'swords',
    inventory: [],
    abilities: [],
    customGroups: [],
    extras: { notes: '', tags: [] },
  });

export const tokenTemplateSchema = createSelectSchema(tokenTemplate);
export const tokenTemplateWithAssetSchema = tokenTemplateSchema
  .extend({
    iconAsset: assetSchema.nullable(),
  })
  .omit({ iconAssetId: true });

export type TokenTemplate = z.infer<typeof tokenTemplateSchema>;
export type TokenTemplateWithAsset = z.infer<
  typeof tokenTemplateWithAssetSchema
>;

export const tokenTemplateUpsertSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  iconAssetId: z.string().nullable().optional(),
  public: z.boolean().default(false),
  metadata: tokenTemplateMetadataSchema.optional(),
});

export const tokenTemplateInventoryItemFormSchema = z.object({
  id: z.string().trim().min(1),
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Name is required` }),
  quantity: z.number().int().nonnegative(),
  notes: z.string(),
  order: z.number().int().nonnegative(),
});

export const tokenTemplateAbilityFormSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Name is required` }),
  description: z.string(),
  bonus: z.string(),
  order: z.number().int().nonnegative(),
});

export const tokenTemplateCustomGroupItemFormSchema = z.object({
  id: z.string().min(1),
  key: z
    .string()
    .trim()
    .min(1, { error: () => t`Key is required` }),
  value: z
    .string()
    .trim()
    .min(1, { error: () => t`Value is required` }),
  order: z.number().int().nonnegative(),
});

export const tokenTemplateCustomGroupFormSchema = z.object({
  id: z.string().min(1),
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Name for the group is required` }),
  items: z.array(tokenTemplateCustomGroupItemFormSchema),
  order: z.number().int().nonnegative(),
});

export const tokenTemplateMetadataFormSchema = z.object({
  type: tokenTemplateTypeSchema,
  stepCount: z.number().int().nonnegative().nullish(),
  iconPreset: z.string(),
  inventory: z.array(tokenTemplateInventoryItemFormSchema),
  abilities: z.array(tokenTemplateAbilityFormSchema),
  customGroups: z.array(tokenTemplateCustomGroupFormSchema),
  extras: z.object({
    notes: z.string(),
    tags: z.array(z.string()),
  }),
});

export const tokenTemplateFormSchema = z.object({
  id: z.string().min(1).optional(),
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Name is required` }),
  description: z.string().nullable().optional(),
  public: z.boolean(),
  metadata: tokenTemplateMetadataFormSchema,
});

export const tokenTemplateDeleteSchema = z.object({
  id: z.string().min(1),
});
export const tokenTemplateGetByIdSchema = z.object({
  id: z.string().min(1),
});
export const tokenTemplateInsertSchema = tokenTemplateUpsertSchema;
export const tokenTemplateUpdateSchema = tokenTemplateUpsertSchema.required({
  id: true,
});

export function getDefaultTokenTemplateValues(): TokenTemplateForm {
  return {
    name: t`New Template`,
    description: null,
    public: false,
    metadata: normalizeTokenTemplateMetadata({}),
  };
}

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

export function getTokenTemplateFormValues(
  template?: TokenTemplateWithAsset | null
): TokenTemplateForm {
  if (!template) return getDefaultTokenTemplateValues();
  return {
    id: template.id,
    name: template.name,
    description: template.description,
    public: template.public,
    metadata: normalizeTokenTemplateMetadata(template.metadata),
  };
}

export type TokenTemplateUpsert = z.infer<typeof tokenTemplateUpsertSchema>;
export type TokenTemplateDelete = z.infer<typeof tokenTemplateDeleteSchema>;
export type TokenTemplateType = z.infer<typeof tokenTemplateTypeSchema>;
export type TokenTemplateMetadata = z.infer<typeof tokenTemplateMetadataSchema>;
export type TokenTemplateForm = z.infer<typeof tokenTemplateFormSchema>;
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
