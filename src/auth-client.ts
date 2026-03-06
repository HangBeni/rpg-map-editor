import { ssoClient } from '@better-auth/sso/client';
import {
  adminClient,
  emailOTPClient,
  inferAdditionalFields,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

import type { auth } from '@/auth';
import { clientEnv } from '@/utils/client-env';

export const authClient = createAuthClient({
  baseURL: clientEnv.VITE_PUBLIC_AUTH_BASE_URL,
  plugins: [
    adminClient(),
    ssoClient(),
    emailOTPClient(),
    inferAdditionalFields<typeof auth>(),
  ],
});
