import { createCollection } from '@tanstack/db';
import { electricCollectionOptions } from '@tanstack/electric-db-collection';

import { getElectricShapeUrl } from '@/collections/_shared/electric';
import { mapChunkKey } from '@/collections/_shared/keys';
import type { CollectionFactoryContext } from '@/collections/_shared/types';
import { mapChunkRowSchema } from '@/collections/map_chunk/schema';

export const createMapChunkCollection = (
  ctx: CollectionFactoryContext,
  input: { mapId: string }
) =>
  createCollection(
    electricCollectionOptions({
      id: `map-chunk:${input.mapId}`,
      shapeOptions: {
        url: getElectricShapeUrl(),
        params: {
          table: 'map_chunk',
          mapId: input.mapId,
        },
      },
      schema: mapChunkRowSchema,
      getKey: (item) =>
        mapChunkKey({
          mapId: item.mapId,
          chunkX: item.chunkX,
          chunkY: item.chunkY,
          layer: item.layer,
        }),
      onInsert: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.mapChunk.upsert.mutate({
          mapId: mutation.modified.mapId,
          chunkX: mutation.modified.chunkX,
          chunkY: mutation.modified.chunkY,
          layer: mutation.modified.layer,
          tiles: mutation.modified.tiles,
          version: mutation.modified.version,
        });

        return { txid: result.txid };
      },
      onUpdate: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const result = await ctx.trpcClient.mapChunk.upsert.mutate({
          mapId: mutation.modified.mapId,
          chunkX: mutation.modified.chunkX,
          chunkY: mutation.modified.chunkY,
          layer: mutation.modified.layer,
          tiles: mutation.modified.tiles,
          version: mutation.modified.version,
        });

        return { txid: result.txid };
      },
      onDelete: async ({ transaction }) => {
        const [mutation] = transaction.mutations;
        const [mapId, chunkX, chunkY, layer] = String(mutation.key).split(':');
        if (!mapId || !chunkX || !chunkY || !layer) {
          throw new Error(`Invalid map chunk key: ${String(mutation.key)}`);
        }
        const result = await ctx.trpcClient.mapChunk.delete.mutate({
          mapId,
          chunkX: Number(chunkX),
          chunkY: Number(chunkY),
          layer,
        });

        return { txid: result.txid };
      },
    })
  );

export type MapChunkCollection = ReturnType<typeof createMapChunkCollection>;
