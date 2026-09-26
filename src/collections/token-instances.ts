import { createCollection } from '@tanstack/react-db';
import type { TRPCClient } from '@trpc/client';
import { scopedTrpcCollectionOptions } from 'trpc-db-collection';

import {
  tokenInstanceSchema,
  tokenPatchSchema,
  tokenPlaceSchema,
} from '@/db/schemas/token-instance/validation';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

import { subscribeCollection } from './utils/subscribe';

interface MapTokenInstancesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  userId: string;
}

const collections = new Map<string, MapTokenInstancesCollection>();

/**
 * Cache key for a per-user, per-map collection instance.
 *
 * @returns A stable string key shared by the getter and cleanup functions.
 */
function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

/**
 * Create the TanStack DB collection of token instances placed on a map.
 *
 * The collection mirrors `token.listForMap` (visibility-filtered server-side)
 * and refreshes on the `map:{id}:tokens` channel. Local mutations are
 * optimistic: each transaction row is pushed to the matching tRPC mutation
 * with `expectedVersion` for optimistic concurrency, and other clients pick
 * the change up through the channel broadcast.
 *
 * @returns A TanStack DB collection of token instance rows, ordered by
 *        creation time and id.
 */
function createMapTokenInstancesCollection({
  mapId,
  trpcClient,
  userId,
}: MapTokenInstancesCollectionOptions) {
  return createCollection({
    ...scopedTrpcCollectionOptions({
      id: `map-token-instances:${getCollectionKey(userId, mapId)}`,
      getKey: (token) => token.id,
      list: () => trpcClient.token.listForMap.query({ mapId }),
      getOne: (id) => trpcClient.token.getForMap.query({ mapId, id }),
      listen: (refresh) =>
        subscribeCollection(
          trpcClient,
          mapId,
          RefetchChannel.mapTokens(mapId),
          refresh
        ),
    }),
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
      }
    },
    onUpdate: async ({ transaction }) => {
      for (const { original, changes } of transaction.mutations) {
        await trpcClient.token.update.mutate(
          tokenPatchSchema.parse({
            ...changes,
            id: original.id,
            expectedVersion: original.version,
          })
        );
      }
    },
    onDelete: async ({ transaction }) => {
      for (const { original } of transaction.mutations) {
        await trpcClient.token.delete.mutate({
          id: original.id,
          expectedVersion: original.version,
        });
      }
    },
  });
}

/**
 * Get (or create) the shared token instances collection for a user and map.
 *
 * Memoized per user+map so the route loader, editor hooks, and cleanup all
 * operate on the same live collection and its single subscription.
 *
 * @param options The map id, tRPC client, and user id that scope the collection.
 * @returns The shared collection instance for that user and map.
 */
export function getMapTokenInstancesCollection(
  options: MapTokenInstancesCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existing = collections.get(key);
  if (existing) return existing;
  const collection = createMapTokenInstancesCollection(options);
  collections.set(key, collection);
  return collection;
}

/**
 * Destroy all token instances collections except the one for `keep`.
 *
 * Called when the editor route is entered or left so abandoned maps stop
 * holding their SSE listeners and in-memory rows.
 *
 * @param keep The user+map whose collection should stay alive, or undefined
 *        to destroy all of them.
 */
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
