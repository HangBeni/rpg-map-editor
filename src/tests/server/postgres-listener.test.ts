import { expect, test } from 'bun:test';
import { Client } from 'pg';

import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'PostgreSQL commits reach the listener and rolled-back notifications do not',
  async () => {
    if (!testUrl) throw new Error('REALTIME_TEST_DATABASE_URL is required');
    const previousUrl = process.env.DATABASE_URL;
    const previousDirectUrl = process.env.DATABASE_URL_UNPOOLED;
    const client = new Client({ connectionString: testUrl });
    await client.connect();
    try {
      const result = await client.query<{ name: string }>(
        'SELECT current_database() AS name'
      );
      if (!result.rows[0]?.name.endsWith('_test'))
        throw new Error('The realtime test database name must end with _test');

      process.env.DATABASE_URL = testUrl;
      process.env.DATABASE_URL_UNPOOLED = testUrl;
      const { dbEnv } = await import('@/utils/db-env');
      assertRealtimeTestConnections(testUrl, dbEnv);
      const {
        startCollectionSync,
        stopCollectionSync,
        waitForCollectionSyncReady,
      } = await import('@/server/collection-sync-listener');
      const { collectionChanges, COLLECTION_RESET_CHANNEL } =
        await import('@/server/collection-sync');
      const events = collectionChanges();
      const iterator = events[Symbol.asyncIterator]();
      startCollectionSync();
      try {
        expect(await waitForCollectionSyncReady()).toBe(true);
        expect((await iterator.next()).value?.channel).toBe(
          COLLECTION_RESET_CHANNEL
        );
        await client.query('BEGIN');
        await client.query('SELECT public.notify_collection_change($1, $2)', [
          'map:realtime-test:notes',
          'rolled-back',
        ]);
        await client.query('ROLLBACK');
        await client.query('SELECT public.notify_collection_change($1, $2)', [
          'map:realtime-test:notes',
          'committed',
        ]);
        const timeout = AbortSignal.timeout(2_000);
        const event = await Promise.race([
          iterator.next(),
          new Promise<never>((_, reject) =>
            timeout.addEventListener(
              'abort',
              () => reject(new Error('Notification timed out')),
              { once: true }
            )
          ),
        ]);
        expect(event.value).toEqual({
          channel: 'map:realtime-test:notes',
          key: 'committed',
        });
        await stopCollectionSync();
        expect(await waitForCollectionSyncReady()).toBe(false);
        startCollectionSync();
        expect(await waitForCollectionSyncReady()).toBe(true);
        expect((await iterator.next()).value?.channel).toBe(
          COLLECTION_RESET_CHANNEL
        );
      } finally {
        await events.close();
        await stopCollectionSync();
      }
    } finally {
      await client.end();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousDirectUrl === undefined)
        delete process.env.DATABASE_URL_UNPOOLED;
      else process.env.DATABASE_URL_UNPOOLED = previousDirectUrl;
    }
  }
);
