import { EventEmitter, on } from 'node:events';

const changes = new EventEmitter();
changes.setMaxListeners(0);

/**
 * Broadcast a change notification for a refetch channel to all connected
 * sync subscriptions in this process.
 *
 * Called by tRPC mutation procedures after a successful write. The event
 * carries only the channel name, never row data, so clients always refetch
 * through their authorized list queries.
 *
 * @param channel A refetch channel name (see `RefetchChannel` in
 *        `src/utils/refetch-channels.ts`) to notify.
 */
export function publishCollectionChange(channel: string) {
  changes.emit('change', channel);
}

/**
 * Async iterator over change events for the sync subscription.
 *
 * Consumed by the `sync.listen` tRPC subscription, which forwards each
 * channel to SSE clients. Yields `[channel]` tuples.
 *
 * @param signal Aborts the iterator when the subscription is cancelled.
 * @returns An async iterable of `[channel: string]` change events.
 */
export function collectionChanges(signal?: AbortSignal) {
  return on(changes, 'change', { signal });
}
