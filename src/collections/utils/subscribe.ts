import type { TRPCClient } from '@trpc/client';

import type { AppRouter } from '@/trpc/routers';

type Stream = {
  listeners: Map<string, Set<(event: CollectionEvent) => void>>;
  subscription: { unsubscribe: () => void };
};

type CollectionEvent = {
  channel: string | null;
  key?: string;
  presence?: string[];
};

const streams = new WeakMap<TRPCClient<AppRouter>, Map<string, Stream>>();

/**
 * Subscribe a collection refresh callback to a refetch channel over a shared
 * SSE connection. One `sync.listen` subscription is opened per map (or
 * globally) per tRPC client and every listener is multiplexed over it, so the
 * editor stays at a single SSE connection no matter how many collections
 * listen. Null-channel events (the "ready" event after connect/reconnect) go
 * to every listener so all collections resync. Pass `mapId` undefined to
 * subscribe globally and filter by `channel`.
 */
export function subscribeCollection(
  client: TRPCClient<AppRouter>,
  mapId: string | undefined,
  channel: string,
  refresh: (event: CollectionEvent) => void
) {
  let byMap = streams.get(client);
  if (!byMap) {
    byMap = new Map<string, Stream>();
    streams.set(client, byMap);
  }
  const key = mapId ?? '';
  let stream = byMap.get(key);
  if (!stream) {
    const listeners = new Map<string, Set<(event: CollectionEvent) => void>>();
    const subscription = client.sync.listen.subscribe(
      { mapId },
      {
        onData: (event) => {
          const callbacks = event.channel
            ? listeners.get(event.channel)
            : new Set([...listeners.values()].flatMap((set) => [...set]));
          callbacks?.forEach((callback) => callback(event));
        },
      }
    );
    stream = { listeners, subscription };
    byMap.set(key, stream);
  }
  let callbacks = stream.listeners.get(channel);
  if (!callbacks) {
    callbacks = new Set();
    stream.listeners.set(channel, callbacks);
  }
  callbacks.add(refresh);
  let active = true;

  return {
    unsubscribe: () => {
      if (!active) return;
      active = false;
      callbacks.delete(refresh);
      if (callbacks.size === 0) stream.listeners.delete(channel);
      if (stream.listeners.size === 0) {
        stream.subscription.unsubscribe();
        if (byMap.get(key) === stream) byMap.delete(key);
      }
    },
  };
}
