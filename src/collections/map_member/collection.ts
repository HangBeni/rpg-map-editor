import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { mapMemberKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapMemberRowSchema } from '@/collections/map_member/schema';

export const createMapMemberCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    queryCollectionOptions({
      id: `map-member:${input.mapId}`,
      queryKey: ['collection', 'map-member', input.mapId],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.mapMember.list.query(input),
      schema: mapMemberRowSchema,
      getKey: (item) =>
        mapMemberKey({
          mapId: item.mapId,
          userId: item.userId,
        }),
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapMember.post.mutate({
              mapId: mutation.modified.mapId,
              userId: mutation.modified.userId,
              role: mutation.modified.role,
            });
          })
        );
        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapMember.update.mutate({
              mapId: mutation.modified.mapId,
              userId: mutation.modified.userId,
              role: mutation.modified.role,
            });
          })
        );
        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const [mapId, userId] = String(mutation.key).split(':');
            if (!mapId || !userId) {
              throw new Error(
                `Invalid map member key: ${String(mutation.key)}`
              );
            }
            await ctx.trpcClient.mapMember.delete.mutate({ mapId, userId });
          })
        );
        await collection.utils.refetch();
      },
    })
  );

export type MapMemberCollection = ReturnType<typeof createMapMemberCollection>;
