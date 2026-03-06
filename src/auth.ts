import { sso } from '@better-auth/sso';
import { hash, verify } from 'argon2';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin, openAPI } from 'better-auth/plugins';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { eq } from 'drizzle-orm';
import { ulid } from 'ulidx';

import { db } from '@/db';
import * as schema from '@/db/schema';

import { name as appName } from '../package.json';
export const OTP_EXPIRATION_TIME = 5;

export const auth = betterAuth({
  appName,
  database: drizzleAdapter(db, {
    provider: 'pg',
  }),
  advanced: {
    database: {
      generateId: () => ulid(),
    },
  },
  user: {
    additionalFields: {
      role: {
        type: ['admin', 'user'],
        defaultValue: 'user',
        input: false,
      },
      permissions: {
        type: 'json',
        input: false,
      },
    },
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 mins
    },
  },
  plugins: [
    admin(),
    sso({
      provisionUser: async ({ user, userInfo }) => {
        const { id: _, ...info } = userInfo;
        await db
          .update(schema.user)
          .set(info)
          .where(eq(schema.user.id, user.id));
      },
    }),
    openAPI(),
    tanstackStartCookies(),
  ],
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    disableSignUp: true,
    password: {
      hash,
      verify: ({ hash, password }) => verify(hash, password),
    },
  },
  telemetry: { enabled: false },
});

export type Session = (typeof auth.$Infer.Session)['session'];

export type User = (typeof auth.$Infer.Session)['user'] & {
  permissions: schema.Permissions;
};
