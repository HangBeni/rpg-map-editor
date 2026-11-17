import { Client } from 'pg';

import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;
if (!testUrl)
  throw new Error(
    'Set REALTIME_TEST_DATABASE_URL to a disposable test database'
  );
const client = new Client({ connectionString: testUrl });
await client.connect();
const result = await client.query<{ name: string }>(
  'SELECT current_database() AS name'
);
if (!result.rows[0]?.name.endsWith('_test')) {
  await client.end();
  throw new Error('The realtime test database name must end with _test');
}
process.env.DATABASE_URL = testUrl;
process.env.DATABASE_URL_UNPOOLED = testUrl;
try {
  const { dbEnv } = await import('@/utils/db-env');
  assertRealtimeTestConnections(testUrl, dbEnv);
} catch (error) {
  await client.end();
  throw error;
}
const { collectionChanges } = await import('@/server/collection-sync');
const { startCollectionSync, stopCollectionSync, waitForCollectionSyncReady } =
  await import('@/server/collection-sync-listener');
const events = collectionChanges();
const iterator = events[Symbol.asyncIterator]();
startCollectionSync();
try {
  if (!(await waitForCollectionSyncReady()))
    throw new Error('PostgreSQL listener did not connect');
  await iterator.next();
  const samples: number[] = [];
  for (let index = 0; index < 100; index++) {
    const start = performance.now();
    await client.query('SELECT public.notify_collection_change($1, $2)', [
      'map:benchmark:notes',
      String(index),
    ]);
    const event = await iterator.next();
    if (event.value?.key !== String(index))
      throw new Error('Unexpected notification');
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  console.log(
    `PostgreSQL notify to application listener: median ${samples[50]?.toFixed(2)} ms, p95 ${samples[95]?.toFixed(2)} ms (100 events)`
  );
} finally {
  await events.close();
  await stopCollectionSync();
  await client.end();
}
