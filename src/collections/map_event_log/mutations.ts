import type { MapEventLogCollection } from '@/collections/map_event_log/collection';

export const appendMapEvent = async (
  collection: MapEventLogCollection,
  input: {
    mapId: string;
    eventType: string;
    payload?: Record<string, unknown>;
  }
) => {
  const tx = collection.insert({
    id: -Date.now(),
    mapId: input.mapId,
    eventType: input.eventType,
    payload: input.payload ?? {},
    createdAt: new Date(),
  });

  await tx.isPersisted.promise;
};
