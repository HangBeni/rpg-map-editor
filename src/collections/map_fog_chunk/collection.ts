import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { mapFogChunkKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapFogChunkRowSchema } from '@/collections/map_fog_chunk/schema';

export const createMapFogChunkCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    queryCollectionOptions({
      id: `map-fog-chunk:${input.mapId}`,
      queryKey: ['collection', 'map-fog-chunk', input.mapId],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.mapFogChunk.list.query(input),
      schema: mapFogChunkRowSchema,
      getKey: (item) =>
        mapFogChunkKey({
          mapId: item.mapId,
          chunkX: item.chunkX,
          chunkY: item.chunkY,
        }),
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapFogChunk.upsert.mutate({
              mapId: mutation.modified.mapId,
              chunkX: mutation.modified.chunkX,
              chunkY: mutation.modified.chunkY,
              state: mutation.modified.state,
              version: mutation.modified.version,
            });
          })
        );

        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapFogChunk.upsert.mutate({
              mapId: mutation.modified.mapId,
              chunkX: mutation.modified.chunkX,
              chunkY: mutation.modified.chunkY,
              state: mutation.modified.state,
              version: mutation.modified.version,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const [mapId, chunkX, chunkY] = String(mutation.key).split(':');
            if (!mapId || !chunkX || !chunkY) {
              throw new Error(
                `Invalid map fog chunk key: ${String(mutation.key)}`
              );
            }
            await ctx.trpcClient.mapFogChunk.delete.mutate({
              mapId,
              chunkX: Number(chunkX),
              chunkY: Number(chunkY),
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type MapFogChunkCollection = ReturnType<
  typeof createMapFogChunkCollection
>;
