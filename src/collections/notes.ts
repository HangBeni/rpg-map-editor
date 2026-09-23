import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type {
  MutationFunctionContext,
  QueryClient,
  QueryFunctionContext,
} from '@tanstack/react-query';
import type { z } from 'zod';

import { noteSchema } from '@/db/schemas/note/validation';
import { onRefetch } from '@/hooks/use-refetch-bus';
import type { TRPCProxy } from '@/router';
import { RefetchChannel } from '@/utils/refetch-channels';

type Note = z.infer<typeof noteSchema>;

interface MapNotesCollectionOptions {
  mapId: string;
  queryClient: QueryClient;
  trpc: TRPCProxy;
  userId: string;
}

const collections = new Map<
  string,
  { collection: MapNotesCollection; unsubscribe: () => void }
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

function createMapNotesCollection({
  mapId,
  queryClient,
  trpc,
  userId,
}: MapNotesCollectionOptions) {
  const listQueryOptions = trpc.note.list.queryOptions({ mapId });
  const listQueryFn = listQueryOptions.queryFn;
  const collectionQueryKey = [
    ...listQueryOptions.queryKey,
    'authenticated-user',
    userId,
  ] as const;

  const insertOptions = trpc.note.insert.mutationOptions();
  const updateOptions = trpc.note.update.mutationOptions();
  const deleteOptions = trpc.note.delete.mutationOptions();

  return createCollection(
    queryCollectionOptions({
      id: `map-notes:${getCollectionKey(userId, mapId)}`,
      queryKey: collectionQueryKey,
      queryFn: async (context: QueryFunctionContext) => {
        if (typeof listQueryFn !== 'function') return [];
        return (await listQueryFn({
          client: queryClient,
          meta: context.meta,
          queryKey: listQueryOptions.queryKey,
          signal: context.signal,
        })) as Note[];
      },
      queryClient,
      schema: noteSchema,
      getKey: (note) => note.id,
      compare: (first, second) =>
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.id.localeCompare(second.id),
      staleTime: 0,
      onInsert: async ({ transaction, collection }) => {
        const mutationFn = insertOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing note.insert mutation function');
        }

        await Promise.all(
          transaction.mutations.map(async ({ modified: note }) => {
            await mutationFn(
              {
                mapId: note.mapId,
                visibility: note.visibility,
                visibilityRules: note.visibilityRules,
                content: note.content,
                posX: note.posX,
                posY: note.posY,
              },
              createMutationContext(
                queryClient,
                insertOptions.mutationKey,
                insertOptions.meta
              )
            );
          })
        );

        void collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        const mutationFn = updateOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing note.update mutation function');
        }

        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const changes = mutation.changes;
            const note = mutation.modified;
            await mutationFn(
              {
                id: note.id,
                visibility: changes.visibility,
                visibilityRules: changes.visibilityRules,
                content: changes.content,
              },
              createMutationContext(
                queryClient,
                updateOptions.mutationKey,
                updateOptions.meta
              )
            );
          })
        );

        void collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        const mutationFn = deleteOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing note.delete mutation function');
        }

        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await mutationFn(
              {
                id: mutation.original.id,
              },
              createMutationContext(
                queryClient,
                deleteOptions.mutationKey,
                deleteOptions.meta
              )
            );
          })
        );

        void collection.utils.refetch();
      },
    })
  );
}

export function getMapNotesCollection(options: MapNotesCollectionOptions) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existing = collections.get(key);
  if (existing) return existing.collection;

  const collection = createMapNotesCollection(options);
  const unsubscribe =
    typeof window === 'undefined'
      ? () => {}
      : onRefetch(RefetchChannel.mapNotes(options.mapId), () => {
          void collection.utils.refetch();
        });
  collections.set(key, { collection, unsubscribe });
  return collection;
}

export function cleanupMapNotesCollectionsExcept(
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

export type MapNotesCollection = ReturnType<typeof createMapNotesCollection>;
