import { t } from '@lingui/core/macro';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import { session, user } from '.';

export const roleSchema = z.enum(['admin', 'user']);

export type Role = z.infer<typeof roleSchema>;

export const userSelectSchema = createSelectSchema(user);

export type User = z.infer<typeof userSelectSchema>;

export const sessionSelectSchema = createSelectSchema(session);

export type Session = z.infer<typeof sessionSelectSchema>;

export const userSessionSchema = z.object({
  session: sessionSelectSchema,
  user: userSelectSchema,
});

export type AuthType = z.infer<typeof userSessionSchema>;

export const changePasswordSchema = z.object({
  newPassword: z
    .string()
    .trim()
    .min(8, { error: () => t`New password must be at least 8 characters` }),
});

export type ChangePassword = z.infer<typeof changePasswordSchema>;

export const currentUserProfileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Name is required` }),
  username: z
    .string()
    .trim()
    .min(1, { error: () => t`Username is required` })
    .optional(),
});

export const userSearchInputSchema = z.object({
  limit: z.number().int().positive().max(100).default(20),
  search: z.string().max(100).default(''),
});

export const userGetByIdsInputSchema = z.object({
  ids: z.array(z.ulid()),
});

export type CurrentUserProfileUpdate = z.infer<
  typeof currentUserProfileUpdateSchema
>;
