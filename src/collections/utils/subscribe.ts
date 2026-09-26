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
 * SSE connection.
 *
 * One `sync.listen` subscription is opened per map (or globally) per tRPC
 * client, and every channel listener is multiplexed over it. This keeps the
 * map editor at a single SSE connection no matter how many collections
 * (tokens, notes, template references, ...) listen on it. Events with a null
 * channel (the initial "ready" event after connect/reconnect) are delivered
 * to every listener so all collections resync after a reconnect.
 *
 * @param client The TRPC client to use for subscribing.
 * @param mapId The ID of the map to subscribe to. If undefined, subscribes to
 *        global events, which means that the `channel` parameter must be used
 *        to filter events.
 * @param channel The channel to listen for events on.
 * @param refresh The callback to invoke when an event is received.
 * @returns An object with an `unsubscribe` method to stop listening for
 *        events. The shared subscription is torn down once its last
 *        listener leaves.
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
