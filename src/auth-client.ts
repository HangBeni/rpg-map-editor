import { apiKeyClient } from '@better-auth/api-key/client';
import {
  anonymousClient,
  inferAdditionalFields,
  usernameClient,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';

import type { auth } from '@/auth';
import { clientEnv } from '@/utils/client-env';

export const authClient = createAuthClient({
  baseURL: clientEnv.VITE_PUBLIC_AUTH_BASE_URL,
  plugins: [
    apiKeyClient(),
    anonymousClient(),
    usernameClient(),
    inferAdditionalFields<typeof auth>(),
  ],
});
