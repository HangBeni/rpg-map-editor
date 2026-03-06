import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { assetRowSchema } from '@/collections/asset/schema';

export const createAssetCollection = (ctx: CollectionFactoryContext) =>
  createCollection(
    queryCollectionOptions({
      id: 'asset',
      queryKey: ['collection', 'asset'],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.asset.list.query(),
      schema: assetRowSchema,
      getKey: (item) => item.id,
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.asset.post.mutate({
              id: mutation.modified.id,
              type: mutation.modified.type,
              url: mutation.modified.url,
              mimeType: mutation.modified.mimeType ?? undefined,
              sizeBytes: mutation.modified.sizeBytes ?? undefined,
            });
          })
        );

        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.asset.update.mutate({
              id: String(mutation.key),
              type: mutation.modified.type,
              url: mutation.modified.url,
              mimeType: mutation.modified.mimeType,
              sizeBytes: mutation.modified.sizeBytes,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.asset.delete.mutate({
              id: String(mutation.key),
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type AssetCollection = ReturnType<typeof createAssetCollection>;
