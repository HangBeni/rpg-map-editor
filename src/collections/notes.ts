import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { collectionOptions, type DbClient } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';

import { noteSchema } from '@/db/schemas/note/validation';
import type { AppRouter } from '@/trpc/routers';

import { collectionSyncErrorKey } from './query-keys';
import { createRowRefresh } from './utils/refresh-rows';

interface MapNotesCollectionOptions {
  mapId: string;
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  dbClient: DbClient;
  userId: string;
}

/**
 * TanStack DB collection of notes on a map. Mirrors `note.listForMap` and
 * refreshes on `map:{id}:notes`. Mutations are optimistic: transaction rows are
 * pushed to the tRPC mutation; other clients pick it up via the channel.
 * Server queries enforce visibility; the UI additionally filters cached rows
 * for the current role.
 */
function createMapNotesCollection({
  mapId,
  trpcClient,
  queryClient,
  dbClient,
  userId,
}: MapNotesCollectionOptions) {
  let confirm: (key: string) => Promise<void>;
  const scope = ['notes', userId, mapId];
  const collection = dbClient.collection(
    collectionOptions(JSON.stringify(scope), () =>
      queryCollectionOptions({
        queryKey: ['collection', ...scope],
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
        },
        onDelete: async ({ transaction }) => {
          for (const { original } of transaction.mutations) {
            await trpcClient.note.delete.mutate({ id: original.id });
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
    async (ids) => {
      const rows = await Promise.all(
        ids.map((id) => trpcClient.note.getForMap.query({ mapId, id }))
      );
      return rows.filter((row) => row !== null);
    },
    (error) =>
      queryClient.setQueryData<Record<string, unknown>>(
        collectionSyncErrorKey(userId, mapId),
        (previous) => ({ ...previous, notes: error })
      )
  );
  // Wired after the collection exists; handlers only call it at runtime.
  confirm = (key) => refresh.confirm(key);
  return Object.assign(collection, { refresh: refresh.refresh });
}

export const getMapNotesCollection = createMapNotesCollection;

export type MapNotesCollection = ReturnType<typeof createMapNotesCollection>;
