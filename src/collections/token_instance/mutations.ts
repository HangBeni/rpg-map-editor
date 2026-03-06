import { ulid } from 'ulidx';

import type { TokenInstanceCollection } from '@/collections/token_instance/collection';

export const createTokenInstance = async (
  collection: TokenInstanceCollection,
  input: {
    mapId: string;
    templateId: string;
    nameOverride?: string;
    posX?: number;
    posY?: number;
    rotation?: number;
    visibility?: 'public' | 'hidden' | 'gm_only';
    metadata?: Record<string, unknown>;
  }
) => {
  const tx = collection.insert({
    id: ulid(),
    mapId: input.mapId,
    templateId: input.templateId,
    nameOverride: input.nameOverride ?? null,
    posX: input.posX ?? 0,
    posY: input.posY ?? 0,
    rotation: input.rotation ?? 0,
    visibility: input.visibility ?? 'public',
    ownerId: '__pending__',
    version: 1,
    metadata: input.metadata ?? {},
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await tx.isPersisted.promise;
};

export const deleteTokenInstance = async (
  collection: TokenInstanceCollection,
  id: string
) => {
  const tx = collection.delete(id);
  await tx.isPersisted.promise;
};
