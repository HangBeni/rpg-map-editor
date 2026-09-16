import { electricCollectionOptions } from '@tanstack/electric-db-collection';
import { createCollection } from '@tanstack/react-db';
import type {
  MutationFunctionContext,
  QueryClient,
} from '@tanstack/react-query';

import {
  electricNoteSchema,
  noteColumnMapper,
  noteParser,
} from '@/electric/note-shape';
import type { TRPCProxy } from '@/router';

interface MapNotesCollectionOptions {
  mapId: string;
  queryClient: QueryClient;
  trpc: TRPCProxy;
  userId: string;
}

const collections = new Map<string, MapNotesCollection>();

function getCollectionKey(userId: string, mapId: string) {
  return JSON.stringify([userId, mapId]);
}

function getShapeUrl(mapId: string) {
  if (typeof window === 'undefined') {
    throw new Error('Electric note collections require a browser origin');
  }

  return new URL(
    `/api/electric/notes/${encodeURIComponent(mapId)}`,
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

function createMapNotesCollection({
  mapId,
  queryClient,
  trpc,
  userId,
}: MapNotesCollectionOptions) {
  const insertOptions = trpc.note.insert.mutationOptions();
  const updateOptions = trpc.note.update.mutationOptions();
  const deleteOptions = trpc.note.delete.mutationOptions();

  return createCollection(
    electricCollectionOptions({
      id: `map-notes:${getCollectionKey(userId, mapId)}`,
      schema: electricNoteSchema,
      getKey: (note) => note.id,
      compare: (first, second) =>
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.id.localeCompare(second.id),
      syncMode: 'eager',
      shapeOptions: {
        url: getShapeUrl(mapId),
        parser: noteParser,
        columnMapper: noteColumnMapper,
        liveSse: false,
        subsetMethod: 'POST',
      },
      onInsert: async ({ transaction }) => {
        const mutationFn = insertOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing note.insert mutation function');
        }

        const txids = await Promise.all(
          transaction.mutations.map(async ({ modified: note }) => {
            const result = await mutationFn(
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
            return result.txid;
          })
        );

        return getMatchingStrategy(txids);
      },
      onUpdate: async ({ transaction }) => {
        const mutationFn = updateOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing note.update mutation function');
        }

        const txids = await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const changes = mutation.changes;
            const note = mutation.modified;
            const result = await mutationFn(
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
            return result.txid;
          })
        );

        return getMatchingStrategy(txids);
      },
      onDelete: async ({ transaction }) => {
        const mutationFn = deleteOptions.mutationFn;
        if (!mutationFn) {
          throw new Error('Missing note.delete mutation function');
        }

        const txids = await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const result = await mutationFn(
              {
                id: mutation.original.id,
              },
              createMutationContext(
                queryClient,
                deleteOptions.mutationKey,
                deleteOptions.meta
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

export function getMapNotesCollection(
  options: MapNotesCollectionOptions
) {
  const key = getCollectionKey(options.userId, options.mapId);
  const existingCollection = collections.get(key);
  if (existingCollection) return existingCollection;

  const collection = createMapNotesCollection(options);
  collections.set(key, collection);
  return collection;
}

export function cleanupMapNotesCollectionsExcept(
  keep: { mapId: string; userId: string } | undefined
) {
  const keepKey = keep ? getCollectionKey(keep.userId, keep.mapId) : null;

  for (const [key, collection] of collections) {
    if (key === keepKey) continue;
    collections.delete(key);
    void collection.cleanup();
  }
}

export type MapNotesCollection = ReturnType<typeof createMapNotesCollection>;
