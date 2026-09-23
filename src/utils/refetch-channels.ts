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
  mapList: 'mapList',
  tokenTemplateList: 'tokenTemplateList',
  mapDetails: (mapId: string) => `map:${mapId}:details`,
  mapTokens: (mapId: string) => `map:${mapId}:tokens`,
  mapNotes: (mapId: string) => `map:${mapId}:notes`,
} as const;

export function getRefetchMapId(channel: string): string | null {
  const match = /^map:([^:]+):(details|tokens|notes)$/.exec(channel);
  return match?.[1] ?? null;
}
