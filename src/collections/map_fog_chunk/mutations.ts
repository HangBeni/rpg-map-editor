import type { MapFogChunkCollection } from '@/collections/map_fog_chunk/collection';

export const upsertMapFogChunk = async (
  collection: MapFogChunkCollection,
  row: {
    mapId: string;
    chunkX: number;
    chunkY: number;
    state: 'visible' | 'hidden' | 'explored';
    version?: number;
  }
) => {
  const tx = collection.insert({
    mapId: row.mapId,
    chunkX: row.chunkX,
    chunkY: row.chunkY,
    state: row.state,
    version: row.version ?? 1,
  });

  await tx.isPersisted.promise;
};

export const removeMapFogChunk = async (
  collection: MapFogChunkCollection,
  key: string
) => {
  const tx = collection.delete(key);
  await tx.isPersisted.promise;
};
