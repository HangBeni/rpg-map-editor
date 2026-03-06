import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapEventLogRowSchema } from '@/collections/map_event_log/schema';

export const createMapEventLogCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string; limit?: number }
) =>
  createCollection(
    queryCollectionOptions({
      id: `map-event-log:${input.mapId}`,
      queryKey: [
        'collection',
        'map-event-log',
        input.mapId,
        input.limit ?? 200,
      ],
      queryClient: ctx.queryClient,
      queryFn: async () =>
        await ctx.trpcClient.mapEventLog.list.query({
          mapId: input.mapId,
          limit: input.limit,
        }),
      schema: mapEventLogRowSchema,
      getKey: (item) => item.id,
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapEventLog.post.mutate({
              mapId: mutation.modified.mapId,
              eventType: mutation.modified.eventType,
              payload: mutation.modified.payload,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapEventLog.delete.mutate({
              id: Number(mutation.key),
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type MapEventLogCollection = ReturnType<
  typeof createMapEventLogCollection
>;
