import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { username } from 'better-auth/plugins';
import { describe, expect, test } from 'bun:test';

import { usernameSessionHooks } from './auth-username';

async function fixture() {
  const database: Record<string, Record<string, unknown>[]> = {
    user: [],
    session: [],
    account: [],
    verification: [],
  };
  const auth = betterAuth({
    baseURL: 'http://localhost:3000',
    secret: 'username-case-test-secret-at-least-32-characters',
    database: memoryAdapter(database),
    plugins: [username()],
    databaseHooks: { session: usernameSessionHooks },
    emailAndPassword: { enabled: true, autoSignIn: false },
    telemetry: { enabled: false },
  });
  await auth.api.signUpEmail({
    body: {
      name: 'Alice',
      username: 'Alice',
      email: 'alice@example.com',
      password: 'correct-password',
    },
  });
  return { auth, database };
}

describe('exact display username login', () => {
  test('accepts the display casing and keeps the normalized username', async () => {
    const { auth, database } = await fixture();
    const result = await auth.api.signInUsername({
      body: { username: 'Alice', password: 'correct-password' },
    });
    expect(result.user.username).toBe('alice');
    expect(result.user.displayUsername).toBe('Alice');
    expect(database.session).toHaveLength(1);
  });

  test.each(['alice', 'ALICE', 'aLiCe', 'unknown'])(
    'rejects %s without issuing a session or cookie',
    async (input) => {
      const { auth, database } = await fixture();
      const response = await auth.api.signInUsername({
        body: { username: input, password: 'correct-password' },
        asResponse: true,
      });
      expect(response.status).toBe(401);
      expect((await response.json()).code).toBe('INVALID_USERNAME_OR_PASSWORD');
      expect(response.headers.get('set-cookie')).toBeNull();
      expect(database.session).toHaveLength(0);
    }
  );

  test('uses the current display casing after a profile update', async () => {
    const { auth, database } = await fixture();
    database.user![0]!.displayUsername = 'ALIce';
    const oldCasing = await auth.api.signInUsername({
      body: { username: 'Alice', password: 'correct-password' },
      asResponse: true,
    });
    expect(oldCasing.status).toBe(401);
    expect(database.session).toHaveLength(0);
    const result = await auth.api.signInUsername({
      body: { username: 'ALIce', password: 'correct-password' },
    });
    expect(result.user.displayUsername).toBe('ALIce');
  });

  test('falls back to the stored username when displayUsername is missing', async () => {
    const { auth, database } = await fixture();
    database.user![0]!.displayUsername = null;
    const result = await auth.api.signInUsername({
      body: { username: 'alice', password: 'correct-password' },
    });
    expect(result.user.username).toBe('alice');
  });

  test('still rejects a wrong password with the exact display casing', async () => {
    const { auth, database } = await fixture();
    const response = await auth.api.signInUsername({
      body: { username: 'Alice', password: 'wrong-password' },
      asResponse: true,
    });
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe('INVALID_USERNAME_OR_PASSWORD');
    expect(database.session).toHaveLength(0);
  });

  test('keeps email login working', async () => {
    const { auth } = await fixture();
    const result = await auth.api.signInEmail({
      body: { email: 'alice@example.com', password: 'correct-password' },
    });
    expect(result.user.email).toBe('alice@example.com');
  });
});
