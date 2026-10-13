import { createCollection } from '@tanstack/react-db';
import type { TRPCClient } from '@trpc/client';
import { scopedTrpcCollectionOptions } from 'trpc-db-collection';

import { noteSchema } from '@/db/schemas/note/validation';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

import { subscribeCollection } from './utils/subscribe';

interface MapNotesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  userId: string;
}

const collections = new Map<string, MapNotesCollection>();

/** Stable cache key for a per-user, per-map collection instance. */
function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

/**
 * TanStack DB collection of notes on a map. Mirrors `note.listForMap` and
 * refreshes on `map:{id}:notes`. Mutations are optimistic: transaction rows are
 * pushed to the tRPC mutation; other clients pick it up via the channel.
 * Visibility filtering happens client-side, so the collection holds all notes
 * the user may read.
 */
function createMapNotesCollection({
  mapId,
  trpcClient,
  userId,
}: MapNotesCollectionOptions) {
  return createCollection({
    ...scopedTrpcCollectionOptions({
      id: `map-notes:${getCollectionKey(userId, mapId)}`,
      getKey: (note) => note.id,
      list: () => trpcClient.note.listForMap.query({ mapId }),
      getOne: (id) => trpcClient.note.getForMap.query({ mapId, id }),
      listen: (refresh) =>
        subscribeCollection(
          trpcClient,
          mapId,
          RefetchChannel.mapNotes(mapId),
          refresh
        ),
    }),
    schema: noteSchema,
    compare: (first, second) =>
      first.createdAt.getTime() - second.createdAt.getTime() ||
      first.id.localeCompare(second.id),
    onInsert: async ({ transaction }) => {
      for (const { modified: note } of transaction.mutations) {
        await trpcClient.note.create.mutate({
          id: note.id,
          mapId: note.mapId,
          visibility: note.visibility,
          visibilityRules: note.visibilityRules,
          content: note.content,
          posX: note.posX,
          posY: note.posY,
        });
      }
    },
    onUpdate: async ({ transaction }) => {
      for (const { original, changes } of transaction.mutations) {
        await trpcClient.note.update.mutate({
          id: original.id,
          data: {
            visibility: changes.visibility,
            visibilityRules: changes.visibilityRules,
            content: changes.content,
          },
        });
      }
    },
    onDelete: async ({ transaction }) => {
      for (const { original } of transaction.mutations) {
        await trpcClient.note.delete.mutate({ id: original.id });
      }
    },
  });
}

/**
 * Get (or create) the shared notes collection for a user+map.
 * Memoized so the route loader, editor hooks, and cleanup share one live collection.
 */
export function getMapNotesCollection(options: MapNotesCollectionOptions) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existing = collections.get(key);
  if (existing) return existing;
  const collection = createMapNotesCollection(options);
  collections.set(key, collection);
  return collection;
}

/**
 * Destroy all notes collections except `keep`. Called on editor route
 * enter/leave so abandoned maps release their SSE listeners and rows.
 */
export async function cleanupMapNotesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;
  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    await collection.cleanup();
  }
}

export type MapNotesCollection = ReturnType<typeof createMapNotesCollection>;
