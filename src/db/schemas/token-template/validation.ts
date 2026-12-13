import { t } from '@lingui/core/macro';
import { createSelectSchema } from 'drizzle-zod';
import z from 'zod';

import { tokenTemplate } from '.';
import { assetSchema } from '../asset/validation';
import type { TokenTemplateRole } from '../enums/validation';
import {
  normalizeTokenTemplateMetadata,
  tokenGridSizeSchema,
  tokenMovementUnitSchema,
  tokenTemplateMetadataSchema,
  tokenTemplateTypeSchema,
} from './metadata/validation';

export type {
  TokenTemplateAbility,
  TokenTemplateCustomGroup,
  TokenTemplateCustomGroupItem,
  TokenTemplateInventoryItem,
} from './metadata/validation';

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
export type TokenTemplateWithAccess = TokenTemplateWithAsset & {
  accessRole: TokenTemplateRole;
};

export const tokenTemplateShareInputSchema = z.object({
  templateId: z.string().min(1),
  role: z.enum(['editor', 'viewer']).default('viewer'),
  userIds: z.array(z.string().min(1)).min(1).max(100),
});

export type TokenTemplateShareInput = z.infer<
  typeof tokenTemplateShareInputSchema
>;

export const tokenTemplateUpsertSchema = z
  .object({
    id: z.string().min(1).optional(),
    expectedVersion: z.number().int().positive().optional(),
    name: z.string().min(1),
    description: z.string().nullable().optional(),
    iconAssetId: z.string().nullable().optional(),
    public: z.boolean().default(false),
    metadata: tokenTemplateMetadataSchema.optional(),
  })
  .refine((input) => input.expectedVersion === undefined || !!input.id, {
    error: 'A template ID is required when an expected version is provided',
    path: ['id'],
  });

export const tokenTemplateInventoryItemFormSchema = z.object({
  id: z.string().trim().min(1),
  iconAssetId: z.string().min(1).nullish(),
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
  movementUnit: tokenMovementUnitSchema,
  iconPreset: z.string(),
  iconAssetId: z.string().min(1).nullish(),
  description: z.string().nullish(),
  gridSize: tokenGridSizeSchema,
  inventory: z.array(tokenTemplateInventoryItemFormSchema),
  abilities: z.array(tokenTemplateAbilityFormSchema),
  customGroups: z.array(tokenTemplateCustomGroupFormSchema),
  extras: z.object({
    notes: z.string(),
    tags: z.array(z.string()),
  }),
});

export function parseTokenTemplateMetadata(value: string) {
  const metadata = normalizeTokenTemplateMetadata(JSON.parse(value));
  return tokenTemplateMetadataFormSchema.parse(metadata);
}

export const tokenTemplateFormSchema = z.object({
  id: z.string().min(1).optional(),
  version: z.number().int().positive().optional(),
  iconAssetId: z.string().min(1).nullable().optional(),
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
    iconAssetId: null,
    description: null,
    public: false,
    metadata: normalizeTokenTemplateMetadata({}),
  };
}

export function getTokenTemplateFormValues(
  template?: TokenTemplateWithAsset | null
): TokenTemplateForm {
  if (!template) return getDefaultTokenTemplateValues();
  return {
    id: template.id,
    version: template.version,
    iconAssetId: template.iconAsset?.id ?? null,
    name: template.name,
    description: template.description,
    public: template.public,
    metadata: normalizeTokenTemplateMetadata(template.metadata),
  };
}

export type TokenTemplateUpsert = z.infer<typeof tokenTemplateUpsertSchema>;
export type TokenTemplateDelete = z.infer<typeof tokenTemplateDeleteSchema>;
export type TokenTemplateType = z.infer<typeof tokenTemplateTypeSchema>;
export type TokenTemplateForm = z.infer<typeof tokenTemplateFormSchema>;
