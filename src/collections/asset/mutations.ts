import { ulid } from 'ulidx';

import type { AssetCollection } from '@/collections/asset/collection';

export const createAsset = async (
  collection: AssetCollection,
  input: {
    url: string;
    type: Array<'image' | 'audio' | 'video' | 'link'>;
    mimeType?: string;
    sizeBytes?: number;
  }
) => {
  const tx = collection.insert({
    id: ulid(),
    type: input.type,
    url: input.url,
    mimeType: input.mimeType ?? null,
    sizeBytes: input.sizeBytes ?? null,
    createdBy: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await tx.isPersisted.promise;
};

export const deleteAsset = async (collection: AssetCollection, id: string) => {
  const tx = collection.delete(id);
  await tx.isPersisted.promise;
};
