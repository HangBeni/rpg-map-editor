import { createCollection } from '@tanstack/react-db';
import type { TRPCClient } from '@trpc/client';
import { scopedTrpcCollectionOptions } from 'trpc-db-collection';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

import { subscribeCollection } from './utils/subscribe';

interface MapTokenTemplateReferencesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  userId: string;
}

const collections = new Map<string, MapTokenTemplateReferencesCollection>();

/** Stable cache key for a per-user, per-map collection instance. */
function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

/**
 * TanStack DB collection of token templates referenced by tokens on a map,
 * including templates the user cannot see directly. Mirrors
 * `tokenTemplate.listReferencedByMap` and listens on `map:{id}:tokens` and
 * `tokenTemplateList`. No local mutation handlers: it exists so the editor can
 * render every placed token with its template data.
 */
function createMapTokenTemplateReferencesCollection({
  mapId,
  trpcClient,
  userId,
}: MapTokenTemplateReferencesCollectionOptions) {
  return createCollection({
    ...scopedTrpcCollectionOptions({
      id: `map-token-template-references:${getCollectionKey(userId, mapId)}`,
      getKey: (template) => template.id,
      list: () => trpcClient.tokenTemplate.listReferencedByMap.query({ mapId }),
      listen: (refresh) => {
        const tokens = subscribeCollection(
          trpcClient,
          mapId,
          RefetchChannel.mapTokens(mapId),
          refresh
        );
        const templates = subscribeCollection(
          trpcClient,
          mapId,
          RefetchChannel.tokenTemplateList,
          refresh
        );
        return {
          unsubscribe: () => {
            tokens.unsubscribe();
            templates.unsubscribe();
          },
        };
      },
    }),
    schema: tokenTemplateWithAssetSchema,
    compare: (first, second) =>
      first.metadata.type.localeCompare(second.metadata.type) ||
      first.name.localeCompare(second.name) ||
      first.id.localeCompare(second.id),
  });
}

/**
 * Get (or create) the shared template-references collection for a user+map.
 * Memoized so the route loader, editor hooks, and cleanup share one live collection.
 */
export function getMapTokenTemplateReferencesCollection(
  options: MapTokenTemplateReferencesCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existing = collections.get(key);
  if (existing) return existing;
  const collection = createMapTokenTemplateReferencesCollection(options);
  collections.set(key, collection);
  return collection;
}

/**
 * Destroy all template-references collections except `keep`. Called on editor
 * route enter/leave so abandoned maps release their SSE listeners and rows.
 */
export async function cleanupMapTokenTemplateReferencesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;
  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    await collection.cleanup();
  }
}

export type MapTokenTemplateReferencesCollection = ReturnType<
  typeof createMapTokenTemplateReferencesCollection
>;
