import { createTRPCClient, localLink } from '@trpc/client';
import { mock } from 'bun:test';
import { Client } from 'pg';
import superjson from 'superjson';

import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;
if (!testUrl)
  throw new Error(
    'Set REALTIME_TEST_DATABASE_URL to a disposable test database'
  );
const sql = new Client({ connectionString: testUrl });
await sql.connect();
const database = await sql.query<{ name: string }>(
  'SELECT current_database() AS name'
);
if (!database.rows[0]?.name.endsWith('_test')) {
  await sql.end();
  throw new Error('The realtime test database name must end with _test');
}
process.env.DATABASE_URL = testUrl;
process.env.DATABASE_URL_UNPOOLED = testUrl;
try {
  const { dbEnv } = await import('@/utils/db-env');
  assertRealtimeTestConnections(testUrl, dbEnv);
} catch (error) {
  await sql.end();
  throw error;
}
mock.module('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings.join(''),
  msg: (strings: TemplateStringsArray) => strings.join(''),
}));
mock.module('@/auth', () => ({ auth: {} }));
mock.module('@/utils/lingui/i18n.server', () => ({ getI18n: () => ({}) }));
const { db } = await import('@/db');
const { router } = await import('@/trpc/init');
const { syncRouter } = await import('@/trpc/routers/sync');
const { startCollectionSync, stopCollectionSync, waitForCollectionSyncReady } =
  await import('@/server/collection-sync-listener');
const templateId = `benchmark-${crypto.randomUUID()}`;
const editorId = `editor-${templateId}`;
const userIds = [templateId, editorId];
const tabIds = [crypto.randomUUID(), crypto.randomUUID()];
const subscriptions: Array<{ unsubscribe: () => void }> = [];
let usersCreated = false;
async function within<T>(promise: Promise<T>, message: string) {
  const timeout = Promise.withResolvers<never>();
  const timer = setTimeout(() => timeout.reject(new Error(message)), 2_000);
  try {
    return await Promise.race([promise, timeout.promise]);
  } finally {
    clearTimeout(timer);
  }
}

try {
  await sql.query(
    'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2), ($3, $3, $4)',
    [
      templateId,
      `${templateId}@example.test`,
      editorId,
      `${editorId}@example.test`,
    ]
  );
  usersCreated = true;
  await sql.query(
    "INSERT INTO token_template (id, name, created_by) VALUES ($1, 'Benchmark', $1)",
    [templateId]
  );
  await sql.query(
    "INSERT INTO token_template_member (template_id, user_id, role) VALUES ($1, $2, 'editor')",
    [templateId, editorId]
  );
  startCollectionSync();
  if (!(await waitForCollectionSyncReady()))
    throw new Error('PostgreSQL listener did not connect');
  const app = router({ sync: syncRouter });
  const clients = userIds.map((userId) =>
    createTRPCClient({
      links: [
        localLink({
          router: app,
          transformer: superjson,
          createContext: async () =>
            ({
              auth: {
                user: { id: userId },
                session: { expiresAt: new Date(Date.now() + 60_000) },
              },
              i18n: { t: (message: string) => message },
            }) as never,
        }),
      ],
    })
  );
  let locked:
    | ReturnType<
        typeof Promise.withResolvers<{ winner: string; elapsed: number }>
      >
    | undefined;
  let unlocked: ReturnType<typeof Promise.withResolvers<void>> | undefined;
  let observerId: string | undefined;
  let startedAt = 0;
  const ready = userIds.map(() => Promise.withResolvers<void>());
  for (const [index, client] of clients.entries()) {
    subscriptions.push(
      client.sync.listen.subscribe(
        { templateId, clientId: tabIds[index] },
        {
          onData: (event) => {
            if (event.channel === null) ready[index]!.resolve();
            if (!event.templatePresence) return;
            const editor = event.templatePresence.find((peer) => peer.editing);
            if (editor && editor.userId !== userIds[index])
              locked?.resolve({
                winner: editor.userId,
                elapsed: performance.now() - startedAt,
              });
            if (!editor && observerId === userIds[index]) unlocked?.resolve();
          },
          onError: (error) => {
            ready[index]!.reject(error);
            locked?.reject(error);
            unlocked?.reject(error);
          },
        }
      )
    );
  }
  await within(
    Promise.all(ready.map((entry) => entry.promise)),
    'Subscription timed out'
  );
  const samples: number[] = [];
  for (let index = 0; index < 100; index++) {
    locked = Promise.withResolvers();
    observerId = undefined;
    startedAt = performance.now();
    const outcomes = await Promise.allSettled(
      clients.map((client, position) =>
        client.sync.setTemplateEditing.mutate({
          templateId,
          clientId: tabIds[position],
          expectedVersion: 1,
          editing: true,
          fields: [],
        })
      )
    );
    const winners = outcomes.flatMap((outcome, position) =>
      outcome.status === 'fulfilled' ? [position] : []
    );
    const loser = outcomes.find((outcome) => outcome.status === 'rejected');
    if (
      winners.length !== 1 ||
      !loser ||
      loser.status !== 'rejected' ||
      loser.reason.data?.code !== 'CONFLICT'
    )
      throw new Error('Expected one editing lock and one conflict');
    const observed = await within(
      locked.promise,
      'Lock notification timed out'
    );
    const winner = winners[0]!;
    if (observed.winner !== userIds[winner])
      throw new Error('Observed the wrong editor');
    samples.push(observed.elapsed);
    observerId = userIds[1 - winner];
    unlocked = Promise.withResolvers();
    await clients[winner]!.sync.setTemplateEditing.mutate({
      templateId,
      clientId: tabIds[winner],
      expectedVersion: 1,
      editing: false,
      fields: [],
    });
    await within(unlocked.promise, 'Unlock notification timed out');
  }
  samples.sort((a, b) => a - b);
  console.log(
    `Competing lock requests to peer notification: median ${samples[50]!.toFixed(2)} ms, p95 ${samples[95]!.toFixed(2)} ms (100 rounds)`
  );
} finally {
  subscriptions.forEach((subscription) => subscription.unsubscribe());
  await stopCollectionSync();
  if (usersCreated)
    await sql.query('DELETE FROM "user" WHERE id IN ($1, $2)', [
      templateId,
      editorId,
    ]);
  await db.$client.end();
  await sql.end();
}
