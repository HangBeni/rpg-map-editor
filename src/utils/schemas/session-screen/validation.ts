import { z } from 'zod';

import { mapFogGroupSchema } from '@/db/schemas/map-fog-group/validation';
import {
  mapChunksInputSchema,
  mapWithChunksSchema,
} from '@/db/schemas/map/validation';
import { noteSchema } from '@/db/schemas/note/validation';
import {
  tokenMoveManySchema,
  tokenInstanceSchema,
} from '@/db/schemas/token-instance/validation';
import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';

export const screenSessionSchema = z.strictObject({
  sessionId: z.string().min(1),
});
export const screenListenSchema = screenSessionSchema.extend({
  clientId: z.string().uuid().optional(),
});
export const screenMoveSchema = tokenMoveManySchema.shape.tokens.element
  .extend({ sessionId: z.string().min(1), expectedMapId: z.string().min(1) })
  .strict();
export const screenChunksSchema = mapChunksInputSchema
  .safeExtend({ sessionId: z.string().min(1) })
  .strict();

export const screenStateSchema = z.object({
  map: mapWithChunksSchema.extend({
    public: z.boolean(),
    fogGroups: mapFogGroupSchema
      .extend({ name: z.literal('Fog'), revealed: z.boolean() })
      .array(),
  }),
  tokens: tokenInstanceSchema
    .extend({ visibility: z.literal('public') })
    .array(),
  templates: tokenTemplateWithAssetSchema.array(),
  notes: noteSchema.extend({ visibility: z.literal('players') }).array(),
  expiresInMs: z.number().nonnegative(),
  showTiles: z.boolean(),
});
