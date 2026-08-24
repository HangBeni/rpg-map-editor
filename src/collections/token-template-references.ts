import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type { QueryClient, QueryFunctionContext } from '@tanstack/react-query';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { TRPCProxy } from '@/router';

interface MapTokenTemplateReferencesCollectionOptions {
  mapId: string;
  queryClient: QueryClient;
  trpc: TRPCProxy;
  userId: string;
}

const collections = new Map<string, MapTokenTemplateReferencesCollection>();

function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

function createMapTokenTemplateReferencesCollection({
  mapId,
  queryClient,
  trpc,
  userId,
}: MapTokenTemplateReferencesCollectionOptions) {
  const listQueryOptions = trpc.tokenTemplate.listReferencedByMap.queryOptions({
    mapId,
  });
  const listQueryFn = listQueryOptions.queryFn;
  const collectionQueryKey = [
    ...listQueryOptions.queryKey,
    'authenticated-user',
    userId,
  ] as const;

  return createCollection(
    queryCollectionOptions({
      id: `map-token-template-references:${getCollectionKey(userId, mapId)}`,
      queryKey: collectionQueryKey,
      queryFn: async (context: QueryFunctionContext) => {
        if (typeof listQueryFn !== 'function') return [];

        return listQueryFn({
          client: queryClient,
          meta: context.meta,
          queryKey: listQueryOptions.queryKey,
          signal: context.signal,
        });
      },
      queryClient,
      schema: tokenTemplateWithAssetSchema,
      getKey: (template) => template.id,
      compare: (first, second) =>
        first.metadata.type.localeCompare(second.metadata.type) ||
        first.name.localeCompare(second.name) ||
        first.id.localeCompare(second.id),
      staleTime: 0,
    })
  );
}

export function getMapTokenTemplateReferencesCollection(
  options: MapTokenTemplateReferencesCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existingCollection = collections.get(key);
  if (existingCollection) return existingCollection;

  const collection = createMapTokenTemplateReferencesCollection(options);
  collections.set(key, collection);
  return collection;
}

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
