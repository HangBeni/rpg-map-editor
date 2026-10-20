import { Client } from 'pg';
import { z } from 'zod';

import { getRefetchMapId, RefetchChannel } from '@/utils/refetch-channels';
import { serverEnv } from '@/utils/server-env';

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
};

const globalForSync = globalThis as typeof globalThis & {
  collectionSync?: SyncState;
};
const state: SyncState = (globalForSync.collectionSync ??= {
  retryDelay: 1_000,
  stopped: false,
});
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
  const client = new Client({
    host: serverEnv.POSTGRES_HOST,
    port: serverEnv.POSTGRES_PORT,
    user: serverEnv.POSTGRES_USER,
    password: serverEnv.POSTGRES_PASSWORD,
    database: serverEnv.POSTGRES_DB,
    ssl: serverEnv.POSTGRES_SSL,
    application_name: 'rpg-collection-sync',
    connectionTimeoutMillis: 10_000,
  });
  state.client = client;
  const disconnect = () => {
    if (state.client !== client) return;
    state.client = undefined;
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
      console.error('Invalid collection sync notification', error);
    }
  });
  state.connecting = (async () => {
    try {
      await client.connect();
      await client.query('LISTEN collection_changed');
      if (state.client !== client || state.stopped) return;
      state.retryDelay = 1_000;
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
