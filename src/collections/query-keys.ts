export const collectionSyncErrorKey = (userId?: string, mapId?: string) =>
  ['collection-sync-error', userId, mapId] as const;

export const mapPresenceKey = (userId?: string, mapId?: string) =>
  ['map-presence', userId, mapId] as const;

export const templatePresenceKey = (userId?: string, templateId?: string) =>
  ['token-presence', userId, templateId] as const;

export const templateCollectionKey = (userId?: string, mapId?: string) =>
  userId === undefined
    ? (['collection', 'templates'] as const)
    : mapId === undefined
      ? (['collection', 'templates', userId] as const)
      : (['collection', 'templates', userId, mapId] as const);
