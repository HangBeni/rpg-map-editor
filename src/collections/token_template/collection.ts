import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { tokenTemplateRowSchema } from '@/collections/token_template/schema';

export const createTokenTemplateCollection = (ctx: CollectionFactoryContext) =>
  createCollection(
    queryCollectionOptions({
      id: 'token-template',
      queryKey: ['collection', 'token-template'],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.tokenTemplate.list.query(),
      schema: tokenTemplateRowSchema,
      getKey: (item) => item.id,
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.tokenTemplate.post.mutate({
              id: mutation.modified.id,
              name: mutation.modified.name,
              description: mutation.modified.description ?? undefined,
              iconAssetId: mutation.modified.iconAssetId ?? undefined,
              metadata: mutation.modified.metadata,
            });
          })
        );

        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.tokenTemplate.update.mutate({
              id: String(mutation.key),
              name: mutation.modified.name,
              description: mutation.modified.description,
              iconAssetId: mutation.modified.iconAssetId,
              metadata: mutation.modified.metadata,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.tokenTemplate.delete.mutate({
              id: String(mutation.key),
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type TokenTemplateCollection = ReturnType<
  typeof createTokenTemplateCollection
>;
