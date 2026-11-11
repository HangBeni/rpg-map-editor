// @ts-nocheck
// RC version mismatch between @tanstack/db and @tanstack/query-db-collection
import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { collectionOptions, type DbClient } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';

import {
  tokenInstanceSchema,
  tokenMoveManySchema,
  tokenPatchSchema,
  tokenPlaceSchema,
} from '@/db/schemas/token-instance/validation';
import type { AppRouter } from '@/trpc/routers';

import { collectionSyncErrorKey } from './query-keys';
import { createRowRefresh } from './utils/refresh-rows';

interface MapTokenInstancesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  dbClient: DbClient;
  userId: string;
}

/**
 * TanStack DB collection of token instances on a map. Mirrors `token.listForMap`
 * (visibility-filtered server-side) and refreshes on `map:{id}:tokens`. Mutations
 * are optimistic: each row is pushed to the tRPC mutation with `expectedVersion`
 * for optimistic concurrency; other clients pick it up via the channel.
 */
function createMapTokenInstancesCollection({
  mapId,
  trpcClient,
  queryClient,
  dbClient,
  userId,
}: MapTokenInstancesCollectionOptions) {
  let confirm: (key: string) => Promise<void>;
  const scope = ['tokens', userId, mapId];
  const collection = dbClient.collection(
    collectionOptions(JSON.stringify(scope), () =>
      queryCollectionOptions({
        queryKey: ['collection', ...scope],
        queryClient,
        queryFn: ({ signal }) =>
          trpcClient.token.listForMap.query({ mapId }, { signal }),
        gcTime: 0,
        staleTime: Infinity,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        getKey: (row) => row.id,
        schema: tokenInstanceSchema,
        compare: (first, second) =>
          first.createdAt.getTime() - second.createdAt.getTime() ||
          first.id.localeCompare(second.id),
        onInsert: async ({ transaction }) => {
          for (const { modified: token } of transaction.mutations) {
            await trpcClient.token.create.mutate(
              tokenPlaceSchema.parse({
                id: token.id,
                mapId: token.mapId,
                templateId: token.templateId,
                posX: token.posX,
                posY: token.posY,
              })
            );
            await confirm(token.id);
          }
        },
        onUpdate: async ({ transaction }) => {
          if (
            transaction.mutations.length > 0 &&
            transaction.mutations.every(({ changes }) =>
              Object.keys(changes).every((key) =>
                ['posX', 'posY', 'modifiedBy', 'updatedAt'].includes(key)
              )
            )
          ) {
            await trpcClient.token.moveMany.mutate(
              tokenMoveManySchema.parse({
                mapId,
                tokens: transaction.mutations.map(({ original, modified }) => ({
                  id: original.id,
                  expectedVersion: original.version,
                  posX: modified.posX,
                  posY: modified.posY,
                })),
              })
            );
            await Promise.all(
              transaction.mutations.map(({ original }) => confirm(original.id))
            );
            return;
          }
          for (const { original, changes } of transaction.mutations) {
            await trpcClient.token.update.mutate(
              tokenPatchSchema.parse({
                ...changes,
                id: original.id,
                expectedVersion: original.version,
              })
            );
            await confirm(original.id);
          }
        },
        onDelete: async ({ transaction }) => {
          for (const { original } of transaction.mutations) {
            await trpcClient.token.delete.mutate({
              id: original.id,
              expectedVersion: original.version,
            });
            await confirm(original.id);
          }
        },
      })
    )
  );
  if ('refresh' in collection)
    return collection as typeof collection & {
      refresh: (key?: string) => Promise<void>;
    };
  const refresh = createRowRefresh(
    collection,
    (id) => trpcClient.token.getForMap.query({ mapId, id }),
    (error) =>
      queryClient.setQueryData<Record<string, unknown>>(
        collectionSyncErrorKey(userId, mapId),
        (previous) => ({ ...previous, tokens: error })
      )
  );
  // Wired after the collection exists; handlers only call it at runtime.
  confirm = (key) => refresh.confirm(key);
  return Object.assign(collection, { refresh: refresh.refresh });
}

export const getMapTokenInstancesCollection = createMapTokenInstancesCollection;

export type MapTokenInstancesCollection = ReturnType<
  typeof createMapTokenInstancesCollection
>;
