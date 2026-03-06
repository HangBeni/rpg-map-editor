import { ulid } from 'ulidx';

import type { NoteCollection } from '@/collections/note/collection';

export const createNote = async (
  collection: NoteCollection,
  input: {
    mapId: string;
    content?: Record<string, unknown>;
    visibility?: 'gm_only' | 'players' | 'custom';
    visibilityRules?: Record<string, unknown>;
    posX?: number;
    posY?: number;
  }
) => {
  const tx = collection.insert({
    id: ulid(),
    mapId: input.mapId,
    ownerId: '__pending__',
    visibility: input.visibility ?? 'gm_only',
    visibilityRules: input.visibilityRules ?? {},
    content: input.content ?? {},
    posX: input.posX ?? 0,
    posY: input.posY ?? 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  await tx.isPersisted.promise;
};

export const deleteNote = async (collection: NoteCollection, id: string) => {
  const tx = collection.delete(id);
  await tx.isPersisted.promise;
};
