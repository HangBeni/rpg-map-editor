import { electricCollectionOptions } from '@tanstack/electric-db-collection';
import { createCollection } from '@tanstack/react-db';

import {
  electricMapPresenceSchema,
  mapPresenceColumnMapper,
  mapPresenceParser,
} from '@/electric/map-presence-shape';

interface MapPresenceCollectionOptions {
  mapId: string;
  userId: string;
}

const collections = new Map<string, MapPresenceCollection>();

function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

function getPresenceKey(presence: {
  connectionId: string;
  mapId: string;
  userId: string;
}) {
  return JSON.stringify([
    presence.mapId,
    presence.userId,
    presence.connectionId,
  ]);
}

function getShapeUrl(mapId: string) {
  if (typeof window === 'undefined') {
    throw new Error('Electric presence collections require a browser origin');
  }

  return new URL(
    `/api/electric/map-presence/${encodeURIComponent(mapId)}`,
    window.location.origin
  ).toString();
}

function createMapPresenceCollection({
  mapId,
  userId,
}: MapPresenceCollectionOptions) {
  return createCollection(
    electricCollectionOptions({
      id: `map-presence:${getCollectionKey(userId, mapId)}`,
      schema: electricMapPresenceSchema,
      getKey: getPresenceKey,
      compare: (first, second) =>
        first.username.localeCompare(second.username) ||
        first.userId.localeCompare(second.userId) ||
        first.connectionId.localeCompare(second.connectionId),
      syncMode: 'eager',
      shapeOptions: {
        url: getShapeUrl(mapId),
        parser: mapPresenceParser,
        columnMapper: mapPresenceColumnMapper,
        subsetMethod: 'POST',
      },
    })
  );
}

export function getMapPresenceCollection(
  options: MapPresenceCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existingCollection = collections.get(key);
  if (existingCollection) return existingCollection;

  const collection = createMapPresenceCollection(options);
  collections.set(key, collection);
  return collection;
}

export function cleanupMapPresenceCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;

  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    void collection.cleanup();
  }
}

export type MapPresenceCollection = ReturnType<
  typeof createMapPresenceCollection
>;
