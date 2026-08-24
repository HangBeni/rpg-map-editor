import { electricCollectionOptions } from '@tanstack/electric-db-collection';
import { createCollection } from '@tanstack/react-db';
import type {
  MutationFunctionContext,
  QueryClient,
} from '@tanstack/react-query';

import type { TokenPatch } from '@/db/schemas/token-instance/validation';
import {
  electricTokenInstanceSchema,
  tokenInstanceColumnMapper,
  tokenInstanceParser,
} from '@/electric/token-instance-shape';
import type { TRPCProxy } from '@/router';

interface MapTokenInstancesCollectionOptions {
  mapId: string;
  queryClient: QueryClient;
  trpc: TRPCProxy;
  userId: string;
}

const collections = new Map<string, MapTokenInstancesCollection>();

function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

function getShapeUrl(mapId: string) {
  if (typeof window === 'undefined') {
    throw new Error('Electric token collections require a browser origin');
  }

  return new URL(
    `/api/electric/token-instances/${encodeURIComponent(mapId)}`,
    window.location.origin
  ).toString();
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

function getMatchingStrategy(txids: number[]) {
  const firstTxid = txids[0];
  if (firstTxid === undefined) return;

  return { txid: txids.length === 1 ? firstTxid : txids };
}

function createMapTokenInstancesCollection({
  mapId,
  queryClient,
  trpc,
  userId,
}: MapTokenInstancesCollectionOptions) {
  const placeOptions = trpc.token.place.mutationOptions();
  const moveOptions = trpc.token.move.mutationOptions();
  const updateOptions = trpc.token.update.mutationOptions();
  const removeOptions = trpc.token.remove.mutationOptions();

  return createCollection(
    electricCollectionOptions({
      id: `map-token-instances:${getCollectionKey(userId, mapId)}`,
      schema: electricTokenInstanceSchema,
      getKey: (token) => token.id,
      compare: (first, second) =>
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.id.localeCompare(second.id),
      syncMode: 'eager',
      shapeOptions: {
        url: getShapeUrl(mapId),
        parser: tokenInstanceParser,
        columnMapper: tokenInstanceColumnMapper,
        liveSse: false,
        subsetMethod: 'POST',
      },
      onInsert: async ({ transaction }) => {
        const mutationFn = placeOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing token.place mutation function');
        }

        const txids = await Promise.all(
          transaction.mutations.map(async ({ modified: token }) => {
            const result = await mutationFn(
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
            return result.txid;
          })
        );

        return getMatchingStrategy(txids);
      },
      onUpdate: async ({ transaction }) => {
        const txids = await Promise.all(
          transaction.mutations.map(async (mutation) => {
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

              const result = await moveOptions.mutationFn(
                {
                  id: token.id,
                  expectedVersion: mutation.original.version,
                  posX: token.posX,
                  posY: token.posY,
                },
                createMutationContext(
                  queryClient,
                  moveOptions.mutationKey,
                  moveOptions.meta
                )
              );
              return result.txid;
            }

            if (!updateOptions.mutationFn) {
              throw new Error('Missing token.update mutation function');
            }

            const changes = mutation.changes;
            const patch: TokenPatch = {
              id: token.id,
              expectedVersion: mutation.original.version,
              templateId: changes.templateId,
              nameOverride: changes.nameOverride,
              posX: changes.posX,
              posY: changes.posY,
              rotation: changes.rotation,
              visibility: changes.visibility,
              metadata: changes.metadata,
            };
            const result = await updateOptions.mutationFn(
              patch,
              createMutationContext(
                queryClient,
                updateOptions.mutationKey,
                updateOptions.meta
              )
            );
            return result.txid;
          })
        );

        return getMatchingStrategy(txids);
      },
      onDelete: async ({ transaction }) => {
        const mutationFn = removeOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing token.remove mutation function');
        }

        const txids = await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const result = await mutationFn(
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
            return result.txid;
          })
        );

        return getMatchingStrategy(txids);
      },
    })
  );
}

export function getMapTokenInstancesCollection(
  options: MapTokenInstancesCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existingCollection = collections.get(key);
  if (existingCollection) return existingCollection;

  const collection = createMapTokenInstancesCollection(options);
  collections.set(key, collection);
  return collection;
}

export function cleanupMapTokenInstancesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;

  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    void collection.cleanup();
  }
}

export type MapTokenInstancesCollection = ReturnType<
  typeof createMapTokenInstancesCollection
>;
