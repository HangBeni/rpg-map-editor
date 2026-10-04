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

/** Stable cache key for a per-user, per-map collection instance. */
function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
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
 * Get (or create) the shared token instances collection for a user+map.
 * Memoized so the route loader, editor hooks, and cleanup share one live collection.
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
 * Destroy all token instances collections except `keep`. Called on editor route
 * enter/leave so abandoned maps release their SSE listeners and rows.
 */
export async function cleanupMapTokenInstancesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;
  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    await collection.cleanup();
  }
}

export type MapTokenInstancesCollection = ReturnType<
  typeof createMapTokenInstancesCollection
>;
