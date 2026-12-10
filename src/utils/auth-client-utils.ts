import { t } from '@lingui/core/macro';

import { authClient } from '@/auth-client';

export const ERROR_CODES = authClient.$ERROR_CODES;

export type ErrorTypes = Partial<
  Record<
    keyof typeof authClient.$ERROR_CODES,
    {
      getMessage: () => string;
    }
  >
>;

export const errorCodes = {
  INVALID_EMAIL_OR_PASSWORD: { getMessage: () => t`Invalid email or password` },
  INVALID_USERNAME_OR_PASSWORD: {
    getMessage: () =>
      t`Invalid username or password. Usernames are case-sensitive; use the exact capitalization shown in settings.`,
  },
  INVALID_USERNAME: {
    getMessage: () => t`Use only letters, numbers, dots and underscores`,
  },
  USERNAME_TOO_SHORT: {
    getMessage: () => t`Username must be at least 3 characters`,
  },
  USERNAME_TOO_LONG: {
    getMessage: () => t`Username must be at most 30 characters`,
  },
  USERNAME_IS_ALREADY_TAKEN: {
    getMessage: () => t`That username is already taken`,
  },
  INVALID_PASSWORD: { getMessage: () => t`Invalid password` },
  USER_ALREADY_EXISTS: { getMessage: () => t`User already exists` },
  EMAIL_NOT_VERIFIED: { getMessage: () => t`Email not verified` },
} satisfies ErrorTypes;

export const getAuthClientErrorMessage = (code: string) => {
  if (code in errorCodes)
    return errorCodes[code as keyof typeof errorCodes].getMessage();

  // Workaround, see: https://github.com/better-auth/better-auth/issues/4386
  if (code.includes('USE_ANOTHER_EMAIL')) return t`Email already in use`;
  if (code.includes('BANNED_USER')) return t`User has been deactivated`;

  return t`An unexpected error occurred`;
};
