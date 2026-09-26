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

/**
 * Cache key for a per-user, per-map collection instance.
 *
 * @returns A stable string key shared by the getter and cleanup functions.
 */
function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

/**
 * Create the TanStack DB collection of token templates referenced by tokens
 * placed on a map, including templates the user cannot see directly.
 *
 * The collection mirrors `tokenTemplate.listReferencedByMap` and listens on
 * two channels: `map:{id}:tokens` (a placed token may reference a new
 * template) and `tokenTemplateList` (template content changed). It has no
 * local mutation handlers; it exists purely so the editor can render every
 * placed token with its template data.
 *
 * @returns A TanStack DB collection of token template rows, ordered by type,
 *        name, and id.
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
 * Get (or create) the shared template-references collection for a user and
 * map.
 *
 * Memoized per user+map so the route loader, editor hooks, and cleanup all
 * operate on the same live collection and its shared subscription.
 *
 * @param options The map id, tRPC client, and user id that scope the collection.
 * @returns The shared collection instance for that user and map.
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
 * Destroy all template-references collections except the one for `keep`.
 *
 * Called when the editor route is entered or left so abandoned maps stop
 * holding their SSE listeners and in-memory rows.
 *
 * @param keep The user+map whose collection should stay alive, or undefined
 *        to destroy all of them.
 */
export function cleanupMapTokenTemplateReferencesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;
  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    void collection.cleanup();
  }
}

export type MapTokenTemplateReferencesCollection = ReturnType<
  typeof createMapTokenTemplateReferencesCollection
>;
