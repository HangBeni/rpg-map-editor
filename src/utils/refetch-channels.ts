/**
 * Channel names for WebSocket-triggered collective refetches.
 *
 * A channel groups the collections that should refetch together after a
 * server-side change. The server broadcasts on a channel; every connected
 * client subscribed to that channel refetches its collections.
 *
 * Shared by the client (subscription) and the server (broadcast).
 */
export const RefetchChannel = {
  mapSharedWith: 'mapSharedWith',
} as const;

export type RefetchChannel = (typeof RefetchChannel)[keyof typeof RefetchChannel];
