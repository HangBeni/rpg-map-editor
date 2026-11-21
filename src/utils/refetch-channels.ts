export const MAX_KEYED_REFRESH_IDS = 1000;

/**
 * Channel names for tRPC subscription change notifications. A channel groups
 * clients that reload after a server-side change; the notification carries no
 * row data, so each list query re-checks access.
 */
export const RefetchChannel = {
  mapList: 'mapList',
  bomSearch: 'bomSearch',
  mapSharedWith: 'mapSharedWith',
  tokenTemplateList: 'tokenTemplateList',
  tileLibrary: 'tileLibrary',
  sessionDiscovery: 'session:discovery',
  mapBuildPlan: (mapId: string) => `map:${mapId}:buildPlan`,
  mapDetails: (mapId: string) => `map:${mapId}:details`,
  mapChunks: (mapId: string) => `map:${mapId}:chunks`,
  mapTokens: (mapId: string) => `map:${mapId}:tokens`,
  mapTokenReferences: (mapId: string) => `map:${mapId}:tokenReferences`,
  mapNotes: (mapId: string) => `map:${mapId}:notes`,
  mapGmHelpers: (mapId: string) => `map:${mapId}:gmHelpers`,
  mapGmPresentation: (mapId: string) => `map:${mapId}:gmPresentation`,
} as const;

const mapChannels = Object.values(RefetchChannel).filter(
  (value): value is (mapId: string) => string => typeof value === 'function'
);
const globalChannels: readonly string[] = Object.values(RefetchChannel).filter(
  (value) => typeof value === 'string'
);

export function isGlobalRefetchChannel(channel: string): boolean {
  return globalChannels.includes(channel);
}

export function isRefetchChannel(channel: string): boolean {
  return isGlobalRefetchChannel(channel) || !!getRefetchMapId(channel);
}

/**
 * Extract the map id from a per-map refetch channel name, or null if the
 * channel is not per-map. Used by `sync.listen` to filter relevant events.
 */
export function getRefetchMapId(channel: string): string | null {
  const mapId = /^map:([^:]+):[^:]+$/.exec(channel)?.[1];
  return mapId &&
    mapChannels.some((makeChannel) => makeChannel(mapId) === channel)
    ? mapId
    : null;
}

/** A null channel is the initial or reconnect snapshot: refresh every target. */
export function dispatchRefetch(
  channel: string | null,
  handlers: Record<string, () => void>
) {
  if (channel === null) {
    Object.values(handlers).forEach((handler) => handler());
  } else if (Object.hasOwn(handlers, channel)) {
    handlers[channel]?.();
  }
}
