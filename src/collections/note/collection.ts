import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { noteRowSchema } from '@/collections/note/schema';

export const createNoteCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    queryCollectionOptions({
      id: `note:${input.mapId}`,
      queryKey: ['collection', 'note', input.mapId],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.note.list.query(input),
      schema: noteRowSchema,
      getKey: (item) => item.id,
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.note.post.mutate({
              id: mutation.modified.id,
              mapId: mutation.modified.mapId,
              visibility: mutation.modified.visibility,
              visibilityRules: mutation.modified.visibilityRules,
              content: mutation.modified.content,
              posX: mutation.modified.posX,
              posY: mutation.modified.posY,
            });
          })
        );

        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.note.update.mutate({
              id: String(mutation.key),
              visibility: mutation.modified.visibility,
              visibilityRules: mutation.modified.visibilityRules,
              content: mutation.modified.content,
              posX: mutation.modified.posX,
              posY: mutation.modified.posY,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.note.delete.mutate({
              id: String(mutation.key),
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type NoteCollection = ReturnType<typeof createNoteCollection>;
