import { createCollection } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';

import { mapChunkKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapChunkRowSchema } from '@/collections/map_chunk/schema';

export const createMapChunkCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    queryCollectionOptions({
      id: `map-chunk:${input.mapId}`,
      queryKey: ['collection', 'map-chunk', input.mapId],
      queryClient: ctx.queryClient,
      queryFn: async () => await ctx.trpcClient.mapChunk.list.query(input),
      schema: mapChunkRowSchema,
      getKey: (item) =>
        mapChunkKey({
          mapId: item.mapId,
          chunkX: item.chunkX,
          chunkY: item.chunkY,
          layer: item.layer,
        }),
      onInsert: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapChunk.upsert.mutate({
              mapId: mutation.modified.mapId,
              chunkX: mutation.modified.chunkX,
              chunkY: mutation.modified.chunkY,
              layer: mutation.modified.layer,
              tiles: mutation.modified.tiles,
              version: mutation.modified.version,
            });
          })
        );

        await collection.utils.refetch();
      },
      onUpdate: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            await ctx.trpcClient.mapChunk.upsert.mutate({
              mapId: mutation.modified.mapId,
              chunkX: mutation.modified.chunkX,
              chunkY: mutation.modified.chunkY,
              layer: mutation.modified.layer,
              tiles: mutation.modified.tiles,
              version: mutation.modified.version,
            });
          })
        );

        await collection.utils.refetch();
      },
      onDelete: async ({ transaction, collection }) => {
        await Promise.all(
          transaction.mutations.map(async (mutation) => {
            const [mapId, chunkX, chunkY, layer] = String(mutation.key).split(
              ':'
            );
            if (!mapId || !chunkX || !chunkY || !layer) {
              throw new Error(`Invalid map chunk key: ${String(mutation.key)}`);
            }
            await ctx.trpcClient.mapChunk.delete.mutate({
              mapId,
              chunkX: Number(chunkX),
              chunkY: Number(chunkY),
              layer,
            });
          })
        );

        await collection.utils.refetch();
      },
    })
  );

export type MapChunkCollection = ReturnType<typeof createMapChunkCollection>;
