import { createCollection } from '@tanstack/db';
import { electricCollectionOptions } from '@tanstack/electric-db-collection';

import { getElectricShapeUrl } from '@/collections/_shared/electric';
import { mapFogChunkKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapFogChunkRowSchema } from '@/collections/map_fog_chunk/schema';

export const createMapFogChunkCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    electricCollectionOptions({
      id: `map-fog-chunk:${input.mapId}`,
      shapeOptions: {
        url: getElectricShapeUrl(),
        params: {
          table: 'map_fog_chunk',
          mapId: input.mapId,
        },
      },
      schema: mapFogChunkRowSchema,
      getKey: (item) =>
        mapFogChunkKey({
          mapId: item.mapId,
          chunkX: item.chunkX,
          chunkY: item.chunkY,
        }),
      onInsert: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.mapFogChunk.upsert.mutate({
          mapId: mutation.modified.mapId,
          chunkX: mutation.modified.chunkX,
          chunkY: mutation.modified.chunkY,
          state: mutation.modified.state,
          version: mutation.modified.version,
        });

        return { txid: result.txid };
      },
      onUpdate: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.mapFogChunk.upsert.mutate({
          mapId: mutation.modified.mapId,
          chunkX: mutation.modified.chunkX,
          chunkY: mutation.modified.chunkY,
          state: mutation.modified.state,
          version: mutation.modified.version,
        });

        return { txid: result.txid };
      },
      onDelete: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const [mapId, chunkX, chunkY] = String(mutation.key).split(':');
        if (!mapId || !chunkX || !chunkY) {
          throw new Error(`Invalid map fog chunk key: ${String(mutation.key)}`);
        }
        const result = await ctx.trpcClient.mapFogChunk.delete.mutate({
          mapId,
          chunkX: Number(chunkX),
          chunkY: Number(chunkY),
        });

        return { txid: result.txid };
      },
    })
  );

export type MapFogChunkCollection = ReturnType<
  typeof createMapFogChunkCollection
>;
