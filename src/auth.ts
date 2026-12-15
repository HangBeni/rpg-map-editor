import { apiKey } from '@better-auth/api-key';
import { getCurrentAuthEndpointContext } from '@better-auth/core/context';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { sendResetPasswordEmail } from '@emails/reset-password-email';
import { sendVerificationEmail } from '@emails/verification-email';
import { hash, verify } from 'argon2';
import { APIError, betterAuth } from 'better-auth';
import {
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
} from 'better-auth/api';
import { anonymous, openAPI, username } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { sql } from 'drizzle-orm';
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
    changeEmail: {
      enabled: true,
      sendChangeEmailConfirmation: async ({ user, newEmail, url }, request) => {
        await sendVerificationEmail(
          { user, newEmail, url },
          getLocaleFromRequest(request)
        );
      },
    },
    deleteUser: {
      enabled: true,
    },
    additionalFields: {
      // Not settable through the API; the anonymous plugin owns this column.
      isAnonymous: { type: 'boolean', input: false },
    },
  },
  plugins: [
    anonymous({
      // Transfer the guest's data to the new account when they upgrade, then
      // let the plugin delete the now-empty anonymous user.
      disableDeleteAnonymousUser: false,
      onLinkAccount: async ({ anonymousUser, newUser }) => {
        const from = anonymousUser.user.id;
        const to = newUser.user.id;
        if (from === to) return;
        await db.transaction(async (tx) => {
          await tx.execute(
            sql`UPDATE token_instance SET owner_id = ${to} WHERE owner_id = ${from}`
          );
          await tx.execute(
            sql`UPDATE token_instance SET modified_by = ${to} WHERE modified_by = ${from}`
          );
          await tx.execute(
            sql`UPDATE note SET owner_id = ${to} WHERE owner_id = ${from}`
          );
          await tx.execute(
            sql`INSERT INTO session_member (session_id, user_id, role, joined_at)
                SELECT session_id, ${to}, role, joined_at
                FROM session_member WHERE user_id = ${from}
                ON CONFLICT (session_id, user_id) DO NOTHING`
          );
        });
      },
    }),
    username(),
    openAPI(),
    tanstackStartCookies(),
    // Dev-only: the ocli CLI authenticates with the API keys this plugin
    // manages. Production builds register it away, so the endpoints and the
    // api_key table are never reachable there.
    ...(import.meta.env.DEV
      ? [
          apiKey({
            enableSessionForAPIKeys: true,
            requireName: true,
            rateLimit: { enabled: false },
            // ocli sends `Authorization: Bearer <key>`; the plugin only reads
            // `x-api-key` by default.
            customAPIKeyGetter: (ctx) => {
              const authorization = ctx.headers?.get('authorization');
              return (
                authorization?.replace(/^Bearer /, '') ||
                ctx.headers?.get('x-api-key') ||
                null
              );
            },
          }),
        ]
      : []),
  ],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== '/change-email') return;
      // Better Auth would skip the current inbox for unverified sessions.
      const session = await getAuthoritativeSessionFromCtx(ctx);
      if (session && (session.user.isAnonymous || !session.user.emailVerified))
        throw new APIError('FORBIDDEN');
    }),
  },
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
      const { path } = getCurrentAuthEndpointContext();
      // Only a confirmed change may send the second link to a new address.
      if (
        path !== '/verify-email' &&
        user.email.trim().toLowerCase() !== serverEnv.OWNER_EMAIL
      )
        return;
      await sendVerificationEmail({ user, url }, getLocaleFromRequest(request));
    },
  },
  telemetry: { enabled: false },
});

export type Session = (typeof auth.$Infer.Session)['session'];

export type User = (typeof auth.$Infer.Session)['user'];
