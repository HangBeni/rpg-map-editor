import { collectionOptions } from '@tanstack/db';
import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { useDbClient } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';
import z from 'zod';

import { useRefetchBroadcast } from '@/hooks/use-refetch-bus';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

const mapSharedWith = collectionOptions('mapSharedWith', (client) =>
  queryCollectionOptions({
    queryKey: ['map', 'getMapSharing'],
    queryFn: () =>
      client
        .requireDependency<TRPCClient<AppRouter>>('trpcClient')
        .map.getMapSharing.query(),
    queryClient: client.requireDependency<QueryClient>('queryClient'),
    getKey: (row) => row.mapId,
    syncMode: 'on-demand',
    schema: z.object({
      mapId: z.string(),
      mapName: z.string(),
      sharedUserCount: z.number().int().nonnegative(),
    }),
  })
);

export function useMapSharedWith() {
  const collection = useDbClient().collection(mapSharedWith);
  // When the server broadcasts a refetch (after a map-sharing change), refetch
  // this collection so every connected client stays in sync.
  useRefetchBroadcast(RefetchChannel.mapSharedWith, () => {
    void collection.utils.refetch();
  });
  return collection;
}
