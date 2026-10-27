import { Client } from 'pg';
import { z } from 'zod';

import { dbEnv } from '@/utils/db-env';
import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';

import {
  COLLECTION_RESET_CHANNEL,
  publishCollectionChange,
} from './collection-sync';

type SyncState = {
  client?: Client;
  connecting?: Promise<void>;
  retry?: ReturnType<typeof setTimeout>;
  retryDelay: number;
  stopped: boolean;
  ready?: boolean;
};

const globalForSync = globalThis as typeof globalThis & {
  collectionSync?: SyncState;
};
const state: SyncState = (globalForSync.collectionSync ??= {
  retryDelay: 1_000,
  stopped: false,
});

// Waiters blocked on the listener becoming live (see waitForCollectionSyncReady).
const readyWaiters = new Set<() => void>();

function setReady(ready: boolean) {
  state.ready = ready;
  if (ready) {
    readyWaiters.forEach((wake) => wake());
    readyWaiters.clear();
  }
}

/**
 * Resolve once this instance's LISTEN connection is live, so a caller can take an
 * initial snapshot that no subsequent change can outrun. Resolves `false`
 * without waiting when the listener is in a failed/backoff state (no active
 * connect), so a broken connection never blocks a subscription; times out if a
 * connect hangs.
 */
export function waitForCollectionSyncReady(
  timeoutMs = 5_000
): Promise<boolean> {
  if (state.ready) return Promise.resolve(true);
  if (!state.connecting) return Promise.resolve(false);
  return new Promise((resolve) => {
    let done = false;
    const wake = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      readyWaiters.delete(wake);
      resolve(true);
    };
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      readyWaiters.delete(wake);
      resolve(false);
    }, timeoutMs);
    readyWaiters.add(wake);
    if (state.ready) wake();
  });
}
const collectionChangeSchema = z.object({
  channel: z
    .string()
    .refine(
      (channel) =>
        !!getRefetchMapId(channel) ||
        Object.values(RefetchChannel).some((value) => value === channel),
      'Unknown collection channel'
    ),
  key: z.string().min(1).optional(),
});

function scheduleReconnect() {
  if (state.stopped || state.retry) return;
  state.retry = setTimeout(() => {
    state.retry = undefined;
    connectListener();
  }, state.retryDelay);
  state.retry.unref?.();
  state.retryDelay = Math.min(state.retryDelay * 2, 30_000);
}

export function startCollectionSync() {
  state.stopped = false;
  connectListener();
}

function connectListener() {
  if (state.stopped || state.client || state.connecting) return;
  // Direct (unpooled) connection: the pooled endpoint does not support LISTEN.
  const client = new Client({
    ...dbEnv.direct,
    application_name: 'rpg-collection-sync',
    connectionTimeoutMillis: 10_000,
  });
  state.client = client;
  const disconnect = () => {
    if (state.client !== client) return;
    state.client = undefined;
    setReady(false);
    void client.end().catch(() => {});
    scheduleReconnect();
  };
  client.on('error', (error) => {
    console.error('Collection sync listener failed', error);
    disconnect();
  });
  client.on('end', disconnect);
  client.on('notification', (message) => {
    if (state.client !== client || message.channel !== 'collection_changed')
      return;
    try {
      const event = collectionChangeSchema.parse(
        JSON.parse(message.payload ?? '')
      );
      publishCollectionChange(event.channel, event.key);
    } catch (error) {
      console.error(
        'Invalid collection sync notification',
        message.payload,
        error
      );
    }
  });
  state.connecting = (async () => {
    try {
      await client.connect();
      await client.query('LISTEN collection_changed');
      if (state.client !== client || state.stopped) return;
      state.retryDelay = 1_000;
      setReady(true);
      publishCollectionChange(COLLECTION_RESET_CHANNEL);
    } catch (error) {
      console.error('Could not connect collection sync listener', error);
      disconnect();
    }
  })().finally(() => {
    state.connecting = undefined;
    if (!state.client) scheduleReconnect();
  });
}

export async function stopCollectionSync() {
  state.stopped = true;
  clearTimeout(state.retry);
  state.retry = undefined;
  const client = state.client;
  state.client = undefined;
  await client?.end().catch(() => {});
  await state.connecting;
}
