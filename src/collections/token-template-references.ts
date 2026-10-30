import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { AppRouter } from '@/trpc/routers';
import { getCollectionKey } from '@/utils/collection';

interface MapTokenTemplateReferencesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  userId: string;
}

const collections = new Map<string, MapTokenTemplateReferencesCollection>();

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
  queryClient,
  userId,
}: MapTokenTemplateReferencesCollectionOptions) {
  return createCollection(
    queryCollectionOptions({
      queryKey: ['collection', 'references', userId, mapId],
      queryClient,
      queryFn: ({ signal }) =>
        trpcClient.tokenTemplate.listReferencedByMap.query(
          { mapId },
          { signal }
        ),
      gcTime: 0,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      getKey: (row) => row.id,
      schema: tokenTemplateWithAssetSchema,
      compare: (first, second) =>
        first.metadata.type.localeCompare(second.metadata.type) ||
        first.name.localeCompare(second.name) ||
        first.id.localeCompare(second.id),
    })
  );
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
 * route enter/leave so abandoned maps release their query observers and rows.
 */
export async function cleanupMapTokenTemplateReferencesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;
  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    await collection.cleanup({ dependents: true });
  }
}

export type MapTokenTemplateReferencesCollection = ReturnType<
  typeof createMapTokenTemplateReferencesCollection
>;
