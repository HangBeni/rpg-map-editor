import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, useRouteContext } from '@tanstack/react-router';
import { useEffect, type ReactNode } from 'react';
import { toast } from 'sonner';

import { subscribeCollection } from '@/collections/utils/subscribe';
import { Loader } from '@/components/ui/loader';
import { RefetchChannel } from '@/utils/refetch-channels';

import MapEditor from './editor';

export function ExistingMapEditor({
  id: mapId,
  sessionId,
  sessionControls,
  sessionToolbar,
  sessionShowTiles = false,
  sessionExpiresAt,
  sessionCurrentMapId,
}: {
  id: string;
  sessionId?: string;
  sessionControls?: ReactNode;
  sessionToolbar?: 'open' | 'closed';
  sessionShowTiles?: boolean;
  sessionExpiresAt?: Date;
  sessionCurrentMapId?: string | null;
}) {
  const { queryClient, trpc, trpcClient } = useRouteContext({
    from: '/_protected',
  });
  const { data: map } = useSuspenseQuery(
    trpc.map.getMapById.queryOptions({ id: mapId, includeChunks: false })
  );

  const { mutate: setTileVisibility, isPending: changingTileVisibility } =
    useMutation(
      trpc.gameSession.setTileVisibility.mutationOptions({
        onSuccess: async () => {
          await Promise.all([
            sessionId
              ? queryClient.invalidateQueries(
                  trpc.gameSession.get.queryOptions({ sessionId })
                )
              : undefined,
            queryClient.invalidateQueries({
              queryKey: trpc.map.getChunks.pathKey(),
            }),
          ]);
        },
        onError: (error) => toast.error(error.message),
      })
    );
  useEffect(() => {
    const detailsSubscription = subscribeCollection(
      trpcClient,
      mapId,
      RefetchChannel.mapDetails(mapId),
      () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.map.getMapById.pathKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.map.sharedWith.queryKey(mapId),
        });
      }
    );
    const chunksSubscription = subscribeCollection(
      trpcClient,
      mapId,
      RefetchChannel.mapChunks(mapId),
      () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.map.getChunks.pathKey(),
        });
      }
    );
    const librarySubscription = subscribeCollection(
      trpcClient,
      mapId,
      RefetchChannel.tileLibrary,
      () => {
        void queryClient.invalidateQueries({
          queryKey: trpc.tileDefinition.list.pathKey(),
        });
        void queryClient.invalidateQueries({
          queryKey: trpc.tileDefinition.sharedWith.pathKey(),
        });
      }
    );
    return () => {
      detailsSubscription.unsubscribe();
      chunksSubscription.unsubscribe();
      librarySubscription.unsubscribe();
    };
  }, [mapId, queryClient, trpc, trpcClient]);

  return (
    <ClientOnly fallback={<Loader />}>
      <MapEditor
        key={mapId}
        map={map}
        playMode={!!sessionId}
        sessionId={sessionId}
        sessionShowTiles={sessionShowTiles}
        sessionExpiresAt={sessionExpiresAt}
        sessionCurrentMapId={sessionCurrentMapId}
        changingTileVisibility={changingTileVisibility}
        onSessionTileVisibilityChange={
          sessionId
            ? (showTiles) => setTileVisibility({ sessionId, showTiles })
            : undefined
        }
        sessionControls={sessionControls}
        sessionToolbar={sessionToolbar}
      />
    </ClientOnly>
  );
}
