import { memoryAdapter } from 'better-auth/adapters/memory';
import { expect, mock, test } from 'bun:test';

// Run separately so these module mocks stay isolated from the other auth tests.
const database = {
  user: [] as { email: string; emailVerified: boolean }[],
  session: [],
  account: [],
  verification: [],
};
const messages: { user: { email: string }; newEmail?: string; url: string }[] =
  [];
const origin = 'http://localhost:3000';
const ownerEmail = 'owner@example.test';
mock.module('@/utils/server-env', () => ({
  serverEnv: {
    BETTER_AUTH_URL: origin,
    BETTER_AUTH_SECRET: 'email-change-test-only-0123456789abcdef',
    OWNER_EMAIL: ownerEmail,
  },
}));
mock.module('@/db', () => ({ db: {} }));
mock.module('@better-auth/drizzle-adapter', () => ({
  drizzleAdapter: () => memoryAdapter(database),
}));
mock.module('@/utils/lingui/i18n.server', () => ({
  getLocaleFromRequest: () => 'en',
}));
mock.module('@emails/reset-password-email', () => ({
  sendResetPasswordEmail: mock(),
}));
mock.module('@emails/verification-email', () => ({
  sendVerificationEmail: async (data: (typeof messages)[number]) => {
    messages.push(data);
  },
}));
const { auth } = await import('@/auth');

test('email changes require both inboxes and preserve the signup verification policy', async () => {
  const email = 'player@example.test';
  const newEmail = 'new@example.test';
  const password = 'example-password';
  await auth.api.signUpEmail({ body: { email, password, name: 'Player' } });
  expect(messages).toHaveLength(0);
  const { headers } = await auth.api.signInEmail({
    body: { email, password },
    returnHeaders: true,
  });
  const cookie = headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const callbackURL = '/settings?emailChange=1';
  const request = await auth.handler(
    new Request(origin + '/api/auth/change-email', {
      method: 'POST',
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify({ newEmail, callbackURL }),
    })
  );
  expect(request.status).toBe(200);
  expect(messages).toHaveLength(1);
  expect(messages[0]).toMatchObject({ user: { email }, newEmail });
  expect(database.user[0]?.email).toBe(email);
  const follow = (index: number) =>
    auth.handler(new Request(messages[index]!.url, { headers: { cookie } }));
  const approved = await follow(0);
  expect(approved.headers.get('location')).toBe(callbackURL);
  expect(messages).toHaveLength(2);
  expect(messages[1]?.user.email).toBe(newEmail);
  expect(database.user[0]?.email).toBe(email);
  const verified = await follow(1);
  expect(verified.headers.get('location')).toBe(callbackURL);
  expect(database.user[0]).toMatchObject({
    email: newEmail,
    emailVerified: true,
  });
  expect((await follow(1)).headers.get('location')).toContain('error=');
  await auth.api.signUpEmail({
    body: { email: ownerEmail, password, name: 'Owner' },
  });
  expect(messages[2]?.user.email).toBe(ownerEmail);
});

test('guest sessions cannot initiate an email change', async () => {
  const count = messages.length;
  const guest = await auth.handler(
    new Request(origin + '/api/auth/sign-in/anonymous', {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: '{}',
    })
  );
  expect(guest.status).toBe(200);
  const cookie = guest.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const request = await auth.handler(
    new Request(origin + '/api/auth/change-email', {
      method: 'POST',
      headers: { cookie, origin, 'content-type': 'application/json' },
      body: JSON.stringify({ newEmail: 'guest@example.test' }),
    })
  );
  expect(request.status).toBe(403);
  expect(messages).toHaveLength(count);
});
