import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { sendResetPasswordEmail } from '@emails/reset-password-email';
import { sendVerificationEmail } from '@emails/verification-email';
import { hash, verify } from 'argon2';
import { betterAuth } from 'better-auth';
import { anonymous, openAPI, username } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { ulid } from 'ulidx';

import { usernameSessionHooks } from '@/auth-username';
import { db } from '@/db';
import { getLocaleFromRequest } from '@/utils/lingui/i18n.server';
import { appName } from '@/utils/name';
import { serverEnv } from '@/utils/server-env';

export const auth = betterAuth({
  appName,
  secret: serverEnv.BETTER_AUTH_SECRET,
  baseURL: serverEnv.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: 'pg',
    transaction: true,
  }),
  advanced: {
    database: {
      generateId: () => ulid(),
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 mins
    },
  },
  user: {
    deleteUser: {
      enabled: true,
    },
  },
  plugins: [
    anonymous({ disableDeleteAnonymousUser: true }),
    username(),
    openAPI(),
    tanstackStartCookies(),
  ],
  databaseHooks: {
    session: usernameSessionHooks,
    user: {
      create: {
        before: async (user) => ({
          data: {
            ...user,
            emailVerified:
              user.email.trim().toLowerCase() !== serverEnv.OWNER_EMAIL,
          },
        }),
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    autoSignIn: false,
    minPasswordLength: 8,
    disableSignUp: false,
    password: {
      hash,
      verify: ({ hash, password }) => verify(hash, password),
    },
    sendResetPassword: ({ user, url }, request) =>
      sendResetPasswordEmail({ user, url }, getLocaleFromRequest(request)),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    sendVerificationEmail: async ({ user, url }, request) => {
      if (user.email.trim().toLowerCase() !== serverEnv.OWNER_EMAIL) return;
      await sendVerificationEmail({ user, url }, getLocaleFromRequest(request));
    },
  },
  telemetry: { enabled: false },
});

export type Session = (typeof auth.$Infer.Session)['session'];

export type User = (typeof auth.$Infer.Session)['user'];
