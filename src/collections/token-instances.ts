import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type {
  MutationFunctionContext,
  QueryClient,
  QueryFunctionContext,
} from '@tanstack/react-query';
import type { z } from 'zod';

import { tokenInstanceSchema } from '@/db/schemas/token-instance/validation';
import { onRefetch } from '@/hooks/use-refetch-bus';
import type { TRPCProxy } from '@/router';
import { RefetchChannel } from '@/utils/refetch-channels';

type TokenInstance = z.infer<typeof tokenInstanceSchema>;

interface MapTokenInstancesCollectionOptions {
  mapId: string;
  queryClient: QueryClient;
  trpc: TRPCProxy;
  userId: string;
}

const collections = new Map<
  string,
  { collection: MapTokenInstancesCollection; unsubscribe: () => void }
>();

function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

function createMutationContext(
  queryClient: QueryClient,
  mutationKey: readonly unknown[] | undefined,
  meta: Record<string, unknown> | undefined
): MutationFunctionContext {
  return {
    client: queryClient,
    meta,
    mutationKey,
  };
}

function createMapTokenInstancesCollection({
  mapId,
  queryClient,
  trpc,
  userId,
}: MapTokenInstancesCollectionOptions) {
  const listQueryOptions = trpc.token.list.queryOptions({ mapId });
  const listQueryFn = listQueryOptions.queryFn;
  const collectionQueryKey = [
    ...listQueryOptions.queryKey,
    'authenticated-user',
    userId,
  ] as const;

  const placeOptions = trpc.token.place.mutationOptions();
  const moveOptions = trpc.token.move.mutationOptions();
  const updateOptions = trpc.token.update.mutationOptions();
  const removeOptions = trpc.token.remove.mutationOptions();

  return createCollection(
    queryCollectionOptions({
      id: `map-token-instances:${getCollectionKey(userId, mapId)}`,
      queryKey: collectionQueryKey,
      queryFn: async (context: QueryFunctionContext) => {
        if (typeof listQueryFn !== 'function') return [];
        return (await listQueryFn({
          client: queryClient,
          meta: context.meta,
          queryKey: listQueryOptions.queryKey,
          signal: context.signal,
        })) as TokenInstance[];
      },
      queryClient,
      schema: tokenInstanceSchema,
      getKey: (token) => token.id,
      compare: (first, second) =>
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.id.localeCompare(second.id),
      staleTime: 0,
      onInsert: async ({ transaction, collection }) => {
        const mutationFn = placeOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing token.place mutation function');
        }

        await Promise.all(
          transaction.mutations.map(async ({ modified: token }) => {
            await mutationFn(
              {
                id: token.id,
                mapId: token.mapId,
                templateId: token.templateId,
                posX: token.posX,
                posY: token.posY,
              },
              createMutationContext(
                queryClient,
                placeOptions.mutationKey,
                placeOptions.meta
              )
            );
          })
        );

        void collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        const moveFn = moveOptions.mutationFn;
        const updateFn = updateOptions.mutationFn;
        if (!moveFn || !updateFn) {
          throw new Error(
            'Missing token.move or token.update mutation function'
          );
        }

        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const changes = mutation.changes;
            const token = mutation.modified;
            const isMove =
              changes.posX !== undefined || changes.posY !== undefined;

            if (isMove) {
              await moveFn(
                {
                  id: token.id,
                  expectedVersion: token.version,
                  posX: changes.posX ?? token.posX,
                  posY: changes.posY ?? token.posY,
                },
                createMutationContext(
                  queryClient,
                  moveOptions.mutationKey,
                  moveOptions.meta
                )
              );
            } else {
              await updateFn(
                {
                  id: token.id,
                  expectedVersion: token.version,
                  templateId: changes.templateId,
                  nameOverride: changes.nameOverride,
                  posX: changes.posX,
                  posY: changes.posY,
                  rotation: changes.rotation,
                  visibility: changes.visibility,
                  metadata: changes.metadata,
                },
                createMutationContext(
                  queryClient,
                  updateOptions.mutationKey,
                  updateOptions.meta
                )
              );
            }
          })
        );

        void collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        const mutationFn = removeOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing token.remove mutation function');
        }

        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await mutationFn(
              {
                id: mutation.original.id,
                expectedVersion: mutation.original.version,
              },
              createMutationContext(
                queryClient,
                removeOptions.mutationKey,
                removeOptions.meta
              )
            );
          })
        );

        void collection.utils.refetch();
      },
    })
  );
}

export function getMapTokenInstancesCollection(
  options: MapTokenInstancesCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existing = collections.get(key);
  if (existing) return existing.collection;

  const collection = createMapTokenInstancesCollection(options);
  const unsubscribe =
    typeof window === 'undefined'
      ? () => {}
      : onRefetch(RefetchChannel.mapTokens(options.mapId), () => {
          void collection.utils.refetch();
        });
  collections.set(key, { collection, unsubscribe });
  return collection;
}

export function cleanupMapTokenInstancesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;

  for (const [key, { collection, unsubscribe }] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    unsubscribe();
    void collection.cleanup();
  }
}

export type MapTokenInstancesCollection = ReturnType<
  typeof createMapTokenInstancesCollection
>;
