import { beforeEach, expect, mock, test } from 'bun:test';
import type { User } from 'better-auth';

const sendVerificationEmail = mock(async () => {});

// Inspect the hooks without initializing auth or connecting to Postgres.
mock.module('better-auth', () => ({
  betterAuth: (options: unknown) => ({ options }),
}));
mock.module('@/db', () => ({ db: {} }));
mock.module('@emails/verification-email', () => ({ sendVerificationEmail }));
mock.module('@emails/reset-password-email', () => ({
  sendResetPasswordEmail: mock(),
}));
mock.module('@/utils/lingui/i18n.server', () => ({
  getLocaleFromRequest: () => 'en',
}));
mock.module('@/utils/server-env', () => ({
  serverEnv: {
    OWNER_EMAIL: 'owner@example.com',
    BETTER_AUTH_SECRET: 'test-secret',
    BETTER_AUTH_URL: 'http://localhost:3000',
    ALLOWED_ORIGINS: ['http://localhost:3000'],
  },
}));

const { auth } = await import('./auth');
const createUser = auth.options.databaseHooks!.user!.create!.before!;
const sendEmail = auth.options.emailVerification!.sendVerificationEmail!;
const user: User = {
  id: 'test-user',
  name: 'Test User',
  email: 'owner@example.com',
  emailVerified: false,
  createdAt: new Date(),
  updatedAt: new Date(),
};

beforeEach(() => {
  sendVerificationEmail.mockClear();
});

test('only the owner requires verification, regardless of email casing', async () => {
  for (const email of ['owner@example.com', 'OWNER@EXAMPLE.COM']) {
    const result = await createUser({ ...user, email, emailVerified: true }, null);
    expect(result).toMatchObject({ data: { emailVerified: false } });
    await sendEmail({ user: { ...user, email }, url: '/verify', token: 'test' });
  }
  expect(sendVerificationEmail).toHaveBeenCalledTimes(2);
});

test('other accounts are verified without sending an email', async () => {
  const otherUser = { ...user, email: 'player@example.com' };
  expect(await createUser(otherUser, null)).toMatchObject({
    data: { emailVerified: true },
  });
  await sendEmail({ user: otherUser, url: '/verify', token: 'test' });
  expect(sendVerificationEmail).not.toHaveBeenCalled();
});

test('signup leaves users signed out and verification is enforced on login', () => {
  expect(auth.options.emailAndPassword).toMatchObject({
    autoSignIn: false,
    requireEmailVerification: true,
  });
  expect(auth.options.emailVerification).toMatchObject({
    sendOnSignUp: true,
    sendOnSignIn: true,
  });
});
