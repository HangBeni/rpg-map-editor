import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { tokenInstanceKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { tokenInstanceRowSchema } from '@/collections/token_instance/schema';

export const createTokenInstanceCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    queryCollectionOptions({
      id: `token-instance:${input.mapId}`,
      queryKey: ['collection', 'token-instance', input.mapId],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.tokenInstance.list.query(input),
      schema: tokenInstanceRowSchema,
      getKey: (item) => tokenInstanceKey({ id: item.id }),
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.tokenInstance.post.mutate({
              id: mutation.modified.id,
              mapId: mutation.modified.mapId,
              templateId: mutation.modified.templateId,
              nameOverride: mutation.modified.nameOverride ?? undefined,
              posX: mutation.modified.posX,
              posY: mutation.modified.posY,
              rotation: mutation.modified.rotation,
              visibility: mutation.modified.visibility,
              metadata: mutation.modified.metadata,
            });
          })
        );

        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.tokenInstance.update.mutate({
              id: String(mutation.key),
              nameOverride: mutation.modified.nameOverride,
              posX: mutation.modified.posX,
              posY: mutation.modified.posY,
              rotation: mutation.modified.rotation,
              visibility: mutation.modified.visibility,
              version: mutation.modified.version,
              metadata: mutation.modified.metadata,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.tokenInstance.delete.mutate({
              id: String(mutation.key),
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type TokenInstanceCollection = ReturnType<
  typeof createTokenInstanceCollection
>;
