import { EventEmitter, on } from 'node:events';

export const COLLECTION_RESET_CHANNEL = 'sync:reset';

type CollectionChange = { channel: string; key?: string };

const globalForEvents = globalThis as typeof globalThis & {
  collectionEvents?: EventEmitter;
};

const emitter = (globalForEvents.collectionEvents ??=
  new EventEmitter().setMaxListeners(0));

export function publishCollectionChange(channel: string, key?: string) {
  emitter.emit('change', { channel, key } satisfies CollectionChange);
}

export function collectionChanges(signal?: AbortSignal) {
  const events = on(emitter, 'change', { signal });
  return {
    // Subscriptions can fail authorization before they start consuming events.
    close: () => events.return?.(),
    async *[Symbol.asyncIterator](): AsyncGenerator<CollectionChange> {
      for await (const [event] of events) yield event as CollectionChange;
    },
  };
}
