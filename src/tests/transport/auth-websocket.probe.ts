import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { expect, mock, spyOn, test } from 'bun:test';
import superjson from 'superjson';

import { publishCollectionChange } from '@/server/collection-sync';
import { listPresence } from '@/server/presence';
import { RefetchChannel } from '@/utils/refetch-channels';

const database: Record<string, unknown[]> = {
  user: [],
  session: [],
  account: [],
  verification: [],
};
const auth = betterAuth({
  database: memoryAdapter(database),
  secret: 'session-test-secret-only-0123456789',
  baseURL: 'http://localhost:3000',
  emailAndPassword: { enabled: true },
  session: { updateAge: 0, cookieCache: { enabled: true } },
  telemetry: { enabled: false },
});
mock.module('@/auth', () => ({ auth }));
mock.module('@/utils/lingui/i18n.server', () => ({ getI18n: () => ({}) }));
mock.module('@/utils/server-env', () => ({
  serverEnv: { BETTER_AUTH_URL: 'http://localhost:3000' },
}));
mock.module('nitro/h3', () => ({
  defineWebSocketHandler: (handler: unknown) => handler,
}));
mock.module('@/db/access', () => ({
  getMapAccessRole: async () => 'owner',
  getTokenTemplateAccessRole: async () => 'owner',
  getTokenTemplateAccess: async () => ({ role: 'owner', version: 1 }),
}));
mock.module('@/server/collection-sync-listener', () => ({
  waitForCollectionSyncReady: async () => true,
}));
const { router } = await import('@/trpc/init');
const { syncRouter } = await import('@/trpc/routers/sync');
mock.module('@/trpc/routers', () => ({
  appRouter: router({ sync: syncRouter }),
}));
const handler = (await import('@/nitro/routes/api/trpc/ws'))
  .default as unknown as {
  open: (peer: unknown) => Promise<void>;
  message: (peer: unknown, event: unknown) => Promise<void>;
  close: (peer: unknown) => Promise<void>;
};

async function waitUntil(condition: () => boolean) {
  const deadline = Date.now() + 1_000;
  while (!condition()) {
    if (Date.now() >= deadline) throw new Error('Timed out');
    await Bun.sleep(5);
  }
}

test('real Better Auth sign-out closes the subscription and removes presence', async () => {
  const signUp = await auth.api.signUpEmail({
    body: { name: 'Test', email: 'test@example.test', password: 'passw0rd!' },
    returnHeaders: true,
  });
  const cookie = signUp.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const headers = new Headers({ cookie });
  const session = database.session![0] as { updatedAt: Date };
  const updatedAt = session.updatedAt.getTime();
  const intervals = spyOn(globalThis, 'setInterval');
  const lookups = spyOn(auth.api, 'getSession');
  const closed: number[] = [];
  const messages: string[] = [];
  const mapId = 'auth-revocation-map';
  const peer = {
    context: {} as Record<string, unknown>,
    request: new Request('http://localhost:3000/api/trpc/ws', {
      headers: { cookie, origin: 'http://localhost:3000' },
    }),
    send: (message: string) => messages.push(message),
    close: (code: number) => closed.push(code),
  };
  try {
    await Bun.sleep(5);
    await handler.open(peer);
    const data = peer.context.trpc as { ctx: Promise<unknown> };
    await data.ctx;
    expect((database.session![0] as typeof session).updatedAt.getTime()).toBe(
      updatedAt
    );
    await handler.message(peer, {
      text: () =>
        JSON.stringify({
          id: 1,
          method: 'subscription',
          params: {
            path: 'sync.listen',
            input: superjson.serialize({
              mapId,
              clientId: crypto.randomUUID(),
            }),
          },
        }),
    });
    await waitUntil(() =>
      listPresence(mapId).includes(signUp.response.user.id)
    );
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'before-sign-out');
    await waitUntil(() =>
      messages.some((value) => value.includes('before-sign-out'))
    );
    const check = intervals.mock.calls.find((call) => call[1] === 15_000)?.[0];
    if (typeof check !== 'function') throw new Error('Missing session check');
    const lookupCount = lookups.mock.calls.length;
    check();
    await waitUntil(() => lookups.mock.calls.length > lookupCount);
    await lookups.mock.results.at(-1)?.value;
    await Promise.resolve();
    expect((database.session![0] as typeof session).updatedAt.getTime()).toBe(
      updatedAt
    );

    await auth.api.signOut({ headers });
    expect(database.session).toHaveLength(0);
    // The stale cookie cache still exists in these copied request headers.
    expect(await auth.api.getSession({ headers })).not.toBeNull();
    check();
    await waitUntil(
      () => closed.length > 0 && listPresence(mapId).length === 0
    );
    expect(closed).toEqual([1008]);
    const count = messages.length;
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'after-sign-out');
    await Bun.sleep(10);
    expect(messages).toHaveLength(count);
  } finally {
    await handler.close(peer);
    intervals.mockRestore();
    lookups.mockRestore();
  }
});
