/**
 * Channel names for tRPC subscription change notifications.
 *
 * A channel groups clients that should reload after a server-side change.
 * The notification contains no row data; each list query checks access.
 */
export const RefetchChannel = {
  mapSharedWith: 'mapSharedWith',
  mapList: 'mapList',
  tokenTemplateList: 'tokenTemplateList',
  tileLibrary: 'tileLibrary',
  mapDetails: (mapId: string) => `map:${mapId}:details`,
  mapChunks: (mapId: string) => `map:${mapId}:chunks`,
  mapTokens: (mapId: string) => `map:${mapId}:tokens`,
  mapNotes: (mapId: string) => `map:${mapId}:notes`,
} as const;

/**
 * Extract the map id from a per-map refetch channel name.
 *
 * Used by the `sync.listen` subscription to decide whether an event is
 * relevant to the subscribing client's map.
 *
 * @param channel A per-map channel name, e.g. `map:{id}:details`.
 * @returns The map id, or null if the channel is not a per-map channel.
 */
export function getRefetchMapId(channel: string): string | null {
  const match = /^map:([^:]+):(details|chunks|tokens|notes)$/.exec(channel);
  return match?.[1] ?? null;
}
