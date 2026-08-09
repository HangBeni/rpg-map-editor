import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type {
  MutationFunctionContext,
  QueryClient,
} from '@tanstack/react-query';

import type { TokenPatch } from '@/db/schemas/token-instance/validation';
import { placedTokenSchema } from '@/db/schemas/token-instance/validation';
import type { TRPCProxy } from '@/router';

interface MapTokenInstancesCollectionOptions {
  mapId: string;
  queryClient: QueryClient;
  trpc: TRPCProxy;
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

export function createMapTokenInstancesCollection({
  mapId,
  queryClient,
  trpc,
}: MapTokenInstancesCollectionOptions) {
  const listQueryOptions = trpc.token.listByMap.queryOptions({ mapId });
  const listQueryFn = listQueryOptions.queryFn;

  const placeOptions = trpc.token.place.mutationOptions();
  const moveOptions = trpc.token.move.mutationOptions();
  const updateOptions = trpc.token.update.mutationOptions();
  const removeOptions = trpc.token.remove.mutationOptions();

  return createCollection(
    queryCollectionOptions({
      id: `map-token-instances:${mapId}`,
      queryKey: listQueryOptions.queryKey,
      queryFn: async (context) => {
        if (typeof listQueryFn !== 'function') return [];

        return listQueryFn({
          client: queryClient,
          meta: context.meta,
          queryKey: listQueryOptions.queryKey,
          signal: context.signal,
        });
      },
      queryClient,
      schema: placedTokenSchema,
      getKey: (token) => token.id,
      compare: (first, second) =>
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.id.localeCompare(second.id),
      onInsert: async ({ collection, transaction }) => {
        if (!placeOptions.mutationFn) {
          throw new Error('Missing token.place mutation function');
        }

        for (const mutation of transaction.mutations) {
          const token = mutation.modified;
          const placedToken = await placeOptions.mutationFn(
            {
              id: token.id,
              mapId: token.mapId,
              posX: token.posX,
              posY: token.posY,
              templateId: token.templateId,
            },
            createMutationContext(
              queryClient,
              placeOptions.mutationKey,
              placeOptions.meta
            )
          );
          collection.utils.writeUpsert(placedToken);
        }

        return { refetch: false };
      },
      onUpdate: async ({ collection, transaction }) => {
        for (const mutation of transaction.mutations) {
          const changedFields = Object.keys(mutation.changes);
          const token = mutation.modified;
          const isPositionOnlyUpdate =
            changedFields.some(
              (field) => field === 'posX' || field === 'posY'
            ) &&
            changedFields.every((field) =>
              ['posX', 'posY', 'modifiedBy', 'updatedAt'].includes(field)
            );

          if (isPositionOnlyUpdate) {
            if (!moveOptions.mutationFn) {
              throw new Error('Missing token.move mutation function');
            }

            const placedToken = await moveOptions.mutationFn(
              { id: token.id, posX: token.posX, posY: token.posY },
              createMutationContext(
                queryClient,
                moveOptions.mutationKey,
                moveOptions.meta
              )
            );
            collection.utils.writeUpsert(placedToken);
            continue;
          }

          if (!updateOptions.mutationFn) {
            throw new Error('Missing token.update mutation function');
          }

          const changes = mutation.changes;
          const patch: TokenPatch = {
            id: token.id,
            ...changes,
          };
          const placedToken = await updateOptions.mutationFn(
            patch,
            createMutationContext(
              queryClient,
              updateOptions.mutationKey,
              updateOptions.meta
            )
          );
          collection.utils.writeUpsert(placedToken);
        }

        return { refetch: false };
      },
      onDelete: async ({ collection, transaction }) => {
        if (!removeOptions.mutationFn) {
          throw new Error('Missing token.remove mutation function');
        }

        for (const mutation of transaction.mutations) {
          const deletedToken = await removeOptions.mutationFn(
            { id: mutation.key },
            createMutationContext(
              queryClient,
              removeOptions.mutationKey,
              removeOptions.meta
            )
          );
          collection.utils.writeDelete(deletedToken.id);
        }

        return { refetch: false };
      },
    })
  );
}

export type MapTokenInstancesCollection = ReturnType<
  typeof createMapTokenInstancesCollection
>;
