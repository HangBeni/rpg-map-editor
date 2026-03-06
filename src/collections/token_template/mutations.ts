import { ulid } from 'ulidx';

import type { TokenTemplateCollection } from '@/collections/token_template/collection';

export const createTokenTemplate = async (
  collection: TokenTemplateCollection,
  input: {
    name: string;
    description?: string;
    iconAssetId?: string;
    metadata?: Record<string, unknown>;
  }
) => {
  const tx = collection.insert({
    id: ulid(),
    name: input.name,
    description: input.description ?? null,
    iconAssetId: input.iconAssetId ?? null,
    metadata: input.metadata ?? {},
    createdBy: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await tx.isPersisted.promise;
};

export const deleteTokenTemplate = async (
  collection: TokenTemplateCollection,
  id: string
) => {
  const tx = collection.delete(id);
  await tx.isPersisted.promise;
};
