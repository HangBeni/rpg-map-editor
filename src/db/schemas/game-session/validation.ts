import { t } from '@lingui/core/macro';
import { z } from 'zod';

const sessionId = z.string().min(1);
const sourceMapId = z.string().min(1, { error: () => t`Select a source map` });
export const sessionMemberRoleSchema = z.enum(['player', 'viewer']);
export const sessionInputSchema = z.object({ sessionId });
export const sessionTileVisibilityInputSchema = sessionInputSchema.extend({
  showTiles: z.boolean(),
});
export const sessionGuestAccessInputSchema = sessionInputSchema.extend({
  allowGuests: z.boolean(),
});
export const joinGuestInputSchema = sessionInputSchema.extend({
  name: z.string().trim().min(1).max(30),
});
export const startSessionInputSchema = z.object({
  sourceMapId,
  allowGuests: z.boolean(),
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Session name is required` })
    .max(60, { error: () => t`Session name must be at most 60 characters` }),
});
export const addSessionMapInputSchema = sessionInputSchema.extend({
  sourceMapId,
});
export const switchSessionMapInputSchema = sessionInputSchema.extend({
  mapId: z.string().min(1),
});
export const inviteSessionInputSchema = sessionInputSchema.extend({
  userIds: z.array(z.string().min(1)).min(1).max(30),
  role: sessionMemberRoleSchema,
});
export const setSessionRoleInputSchema = sessionInputSchema.extend({
  userId: z.string().min(1),
  role: sessionMemberRoleSchema,
});
export const revokeSessionInputSchema = sessionInputSchema.extend({
  userId: z.string().min(1),
});
export const sessionSearchSchema = z.object({
  map: z.string().min(1).optional(),
  // Router's JSON serializer quotes strings, so ?guest=1 arrives as 1 or "1"; normalize to 1.
  guest: z
    .union([z.literal('1'), z.literal(1)])
    .transform(() => 1 as const)
    .optional(),
});
