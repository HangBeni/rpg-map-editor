import { t } from '@lingui/core/macro';
import { differenceInCalendarDays } from 'date-fns';
import { createSelectSchema } from 'drizzle-zod';
import { z } from 'zod';

import { session, user } from '.';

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

export const usernameSchema = z
  .string()
  .trim()
  .min(3, { error: () => t`Username must be at least 3 characters` })
  .max(30, { error: () => t`Username must be at most 30 characters` })
  .regex(/^[a-zA-Z0-9_.]+$/, {
    error: () => t`Use only letters, numbers, dots and underscores`,
  });

export type Username = z.infer<typeof usernameSchema>;

export const updateUsernameSchema = z.object({
  username: usernameSchema,
});

export type UpdateUsername = z.infer<typeof updateUsernameSchema>;

// Display name is not unique (unlike username) — it just needs to be present.
export const nameSchema = z
  .string()
  .trim()
  .min(1, { error: () => t`Name is required` })
  .max(50, { error: () => t`Name must be at most 50 characters` });

export type Name = z.infer<typeof nameSchema>;

export const updateNameSchema = z.object({
  name: nameSchema,
});

export type UpdateName = z.infer<typeof updateNameSchema>;

export const userGetByIdsInputSchema = z.object({
  ids: z.array(z.ulid()),
});

export type CurrentUserProfileUpdate = z.infer<
  typeof currentUserProfileUpdateSchema
>;

export const changeCurrentUserPasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .trim()
      .min(1, { error: () => t`Current password is required` }),
    newPassword: z
      .string()
      .trim()
      .min(1, { error: () => t`New password is required` })
      .min(8, { error: () => t`New password must be at least 8 characters` }),
    newPasswordConfirmation: z
      .string()
      .trim()
      .min(1, { error: () => t`New password is required` }),
  })
  .refine((data) => data.newPassword === data.newPasswordConfirmation, {
    error: () => t`New passwords must match`,
    path: ['newPasswordConfirmation'],
  });

export type ChangeCurrentUserPassword = z.infer<
  typeof changeCurrentUserPasswordSchema
>;

export function createDefaultChangeCurrentUserPassword(
  opts?: Partial<ChangeCurrentUserPassword>
): ChangeCurrentUserPassword {
  return {
    currentPassword: '',
    newPassword: '',
    newPasswordConfirmation: '',
    ...opts,
  };
}

export const currentUserDeleteSchema = z.object({
  password: z
    .string()
    .trim()
    .min(1, { error: () => t`Password is required` }),
});

export type CurrentUserDelete = z.infer<typeof currentUserDeleteSchema>;

export const createApiKeySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, { error: () => t`Name is required` })
      .max(32, { error: () => t`Name must be at most 32 characters` }),
    expiresAt: z.date().optional(),
  })
  .refine(
    (data) => {
      if (!data.expiresAt) return true;
      const days = differenceInCalendarDays(data.expiresAt, new Date());
      return days >= 1 && days <= 365;
    },
    {
      error: () => t`Expiration date must be between 1 and 365 days from now`,
      path: ['expiresAt'],
    }
  );

export type CreateApiKey = z.infer<typeof createApiKeySchema>;

export function createDefaultApiKey(
  opts?: Partial<CreateApiKey>
): CreateApiKey {
  return {
    name: '',
    expiresAt: undefined,
    ...opts,
  };
}
