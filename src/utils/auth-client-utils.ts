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
