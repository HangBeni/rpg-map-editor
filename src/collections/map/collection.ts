import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapRowSchema } from '@/collections/map/schema';

export const createMapCollection = (ctx: CollectionFactoryContext) =>
  createCollection(
    queryCollectionOptions({
      id: 'map',
      queryKey: ['collection', 'map'],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.map.list.query(),
      schema: mapRowSchema,
      getKey: (item) => item.id,
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const {
              ownerId: _ownerId,
              createdAt: _createdAt,
              updatedAt: _updatedAt,
              ...insertable
            } = mutation.modified;
            await ctx.trpcClient.map.post.mutate(insertable);
          })
        );
        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const changes = mutation.changes;
            await ctx.trpcClient.map.update.mutate({
              id: String(mutation.key),
              name: changes.name,
              width: changes.width,
              height: changes.height,
              chunkSize: changes.chunkSize,
              metadata: changes.metadata,
            });
          })
        );
        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.map.delete.mutate({
              id: String(mutation.key),
            });
          })
        );
        await collection.utils.refetch();
      },
    })
  );

export type MapCollection = ReturnType<typeof createMapCollection>;
