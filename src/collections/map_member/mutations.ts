import type { MapMemberCollection } from '@/collections/map_member/collection';

export const upsertMapMember = async (
  collection: MapMemberCollection,
  row: {
    mapId: string;
    userId: string;
    role: 'owner' | 'gm' | 'player' | 'viewer';
  }
) => {
  const tx = collection.insert({
    ...row,
    joinedAt: new Date(),
  });

  await tx.isPersisted.promise;
};

export const setMapMemberRole = async (
  collection: MapMemberCollection,
  key: string,
  role: 'owner' | 'gm' | 'player' | 'viewer'
) => {
  const tx = collection.update(key, (draft) => {
    draft.role = role;
  });

  await tx.isPersisted.promise;
};

export const removeMapMember = async (
  collection: MapMemberCollection,
  key: string
) => {
  const tx = collection.delete(key);
  await tx.isPersisted.promise;
};
