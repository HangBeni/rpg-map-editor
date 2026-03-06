import type { MapCollection } from '@/collections/map/collection';

export const createMap = async (
  collection: MapCollection,
  input: {
    id: string;
    name: string;
    width: number;
    height: number;
    chunkSize: number;
    metadata?: Record<string, unknown>;
  }
) => {
  const tx = collection.insert({
    id: input.id,
    ownerId: '__pending__',
    name: input.name,
    width: input.width,
    height: input.height,
    chunkSize: input.chunkSize,
    metadata: input.metadata ?? {},
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await tx.isPersisted.promise;
};

export const updateMap = async (
  collection: MapCollection,
  id: string,
  updater: (draft: {
    name: string;
    width: number;
    height: number;
    chunkSize: number;
    metadata: Record<string, unknown>;
  }) => void
) => {
  const tx = collection.update(id, (draft) => {
    updater(
      draft as unknown as {
        name: string;
        width: number;
        height: number;
        chunkSize: number;
        metadata: Record<string, unknown>;
      }
    );
  });
  await tx.isPersisted.promise;
};

export const deleteMap = async (collection: MapCollection, id: string) => {
  const tx = collection.delete(id);
  await tx.isPersisted.promise;
};
