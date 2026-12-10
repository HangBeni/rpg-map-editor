import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';

class FakeClient extends EventEmitter {
  async connect() {}
  async query() {}
  async end() {
    this.emit('end');
  }
}

mock.module('pg', () => ({ Client: FakeClient }));
mock.module('@/utils/db-env', () => ({ dbEnv: { direct: {} } }));

const { startCollectionSync, stopCollectionSync, waitForCollectionSyncReady } =
  await import('@/server/collection-sync-listener');

test('stopping the listener clears readiness before a restart', async () => {
  try {
    startCollectionSync();
    expect(await waitForCollectionSyncReady()).toBe(true);
    await stopCollectionSync();
    expect(await waitForCollectionSyncReady()).toBe(false);
    startCollectionSync();
    expect(await waitForCollectionSyncReady()).toBe(true);
  } finally {
    await stopCollectionSync();
  }
});
