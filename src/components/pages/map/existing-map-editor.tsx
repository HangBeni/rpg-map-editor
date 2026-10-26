import { useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, useRouteContext } from '@tanstack/react-router';
import { type ReactNode } from 'react';
import { toast } from 'sonner';

import { Loader } from '@/components/ui/loader';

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
  const { queryClient, trpc } = useRouteContext({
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
