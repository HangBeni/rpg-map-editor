// @ts-nocheck
// RC version mismatch between @tanstack/db and @tanstack/query-db-collection
import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { collectionOptions, type DbClient } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { AppRouter } from '@/trpc/routers';

/**
 * Without mapId, loads the user's available token library. With mapId, loads
 * templates referenced by that map, including ones outside the user's library.
 * Each source keeps its own collection and query cache key.
 */
export function getTokenTemplatesCollection({
  trpcClient,
  queryClient,
  dbClient,
  userId,
  mapId,
}: {
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  dbClient: DbClient;
  userId: string;
  mapId?: string;
}) {
  const scope =
    mapId === undefined ? ['templates', userId] : ['templates', userId, mapId];
  return dbClient.collection(
    collectionOptions(JSON.stringify(scope), () =>
      queryCollectionOptions({
        queryKey: ['collection', ...scope],
        queryClient,
        queryFn: ({ signal }) =>
          mapId === undefined
            ? trpcClient.tokenTemplate.listForEditor.query(undefined, {
                signal,
              })
            : trpcClient.tokenTemplate.listReferencedByMap.query(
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
    )
  );
}

export type TokenTemplatesCollection = ReturnType<
  typeof getTokenTemplatesCollection
>;
