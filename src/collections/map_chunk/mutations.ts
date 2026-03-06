import type { MapChunkCollection } from '@/collections/map_chunk/collection';

export const upsertMapChunk = async (
  collection: MapChunkCollection,
  row: {
    mapId: string;
    chunkX: number;
    chunkY: number;
    layer: string;
    tiles: Record<string, unknown>;
    version?: number;
  }
) => {
  const tx = collection.insert({
    mapId: row.mapId,
    chunkX: row.chunkX,
    chunkY: row.chunkY,
    layer: row.layer,
    tiles: row.tiles,
    version: row.version ?? 1,
  });

  await tx.isPersisted.promise;
};

export const patchMapChunk = async (
  collection: MapChunkCollection,
  key: string,
  updater: (draft: { tiles: Record<string, unknown>; version: number }) => void
) => {
  const tx = collection.update(key, (draft) => {
    updater(draft as { tiles: Record<string, unknown>; version: number });
  });

  await tx.isPersisted.promise;
};

export const removeMapChunk = async (
  collection: MapChunkCollection,
  key: string
) => {
  const tx = collection.delete(key);
  await tx.isPersisted.promise;
};
