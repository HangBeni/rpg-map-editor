import { electricCollectionOptions } from '@tanstack/electric-db-collection';
import { createCollection } from '@tanstack/react-db';

import {
  electricTokenInstanceSchema,
  tokenInstanceColumnMapper,
  tokenInstanceParser,
} from '@/electric/token-instance-shape';

interface MapElectricTokenInstancesCollectionOptions {
  mapId: string;
  userId: string;
}

export function createMapElectricTokenInstancesCollection({
  mapId,
  userId,
}: MapElectricTokenInstancesCollectionOptions) {
  return createCollection(
    electricCollectionOptions({
      id: `map-token-instances:${userId}:${mapId}`,
      schema: electricTokenInstanceSchema,
      getKey: (token) => token.id,
      syncMode: 'eager',
      shapeOptions: {
        url: `/api/electric/token-instances/${encodeURIComponent(mapId)}`,
        parser: tokenInstanceParser,
        columnMapper: tokenInstanceColumnMapper,
        liveSse: false,
        subsetMethod: 'POST',
      },
    })
  );
}

export type MapElectricTokenInstancesCollection = ReturnType<
  typeof createMapElectricTokenInstancesCollection
>;
