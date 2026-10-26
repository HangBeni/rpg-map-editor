import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';

import { noteSchema } from '@/db/schemas/note/validation';
import type { AppRouter } from '@/trpc/routers';
import { getCollectionKey } from '@/utils/collection';

import { createRowRefresh } from './utils/refresh-rows';

interface MapNotesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  userId: string;
}

const collections = new Map<string, MapNotesCollection>();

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
  queryClient,
  userId,
}: MapNotesCollectionOptions) {
  let confirm: (key: string) => Promise<void>;
  const collection = createCollection(
    queryCollectionOptions({
      queryKey: ['collection', 'notes', userId, mapId],
      queryClient,
      queryFn: ({ signal }) =>
        trpcClient.note.listForMap.query({ mapId }, { signal }),
      gcTime: 0,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      getKey: (row) => row.id,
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
          await confirm(note.id);
        }
        return { refetch: false };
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
          await confirm(original.id);
        }
        return { refetch: false };
      },
      onDelete: async ({ transaction }) => {
        for (const { original } of transaction.mutations) {
          await trpcClient.note.delete.mutate({ id: original.id });
          await confirm(original.id);
        }
        return { refetch: false };
      },
    })
  );
  const refresh = createRowRefresh(
    collection,
    (id) => trpcClient.note.getForMap.query({ mapId, id }),
    (error) =>
      queryClient.setQueryData<Record<string, unknown>>(
        ['collection-sync-error', userId, mapId],
        (previous) => ({ ...previous, notes: error })
      )
  );
  // Wired after the collection exists; handlers only call it at runtime.
  confirm = (key) => refresh.confirm(key);
  return Object.assign(collection, { refresh: refresh.refresh });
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
 * enter/leave so abandoned maps release their query observers and rows.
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
