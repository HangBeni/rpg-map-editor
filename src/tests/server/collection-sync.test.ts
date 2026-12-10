import { expect, test } from 'bun:test';

import {
  collectionChanges,
  publishCollectionChange,
} from '@/server/collection-sync';

test('a subscription can close before consuming its first notification', async () => {
  const events = collectionChanges();
  await events.close();
  publishCollectionChange('map:map-1:tokens', 'token');
  expect(await events[Symbol.asyncIterator]().next()).toEqual({
    done: true,
    value: undefined,
  });
});

test('notifications queued before the first read retain their row key', async () => {
  const events = collectionChanges();
  try {
    publishCollectionChange('map:map-1:tokens', 'token');
    expect(await events[Symbol.asyncIterator]().next()).toEqual({
      done: false,
      value: { channel: 'map:map-1:tokens', key: 'token' },
    });
  } finally {
    await events.close();
  }
});
