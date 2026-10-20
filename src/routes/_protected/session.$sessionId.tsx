import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { Suspense, useEffect, useRef, useState } from 'react';

import { cleanupInactiveMapCollections } from '@/collections/map-editor';
import { CollectionSyncStatus } from '@/components/collection-sync-status';
import { ExistingMapEditor } from '@/components/pages/map/existing-map-editor';
import { SessionToolbar } from '@/components/pages/map/session/session-toolbar';
import { SessionUnavailable } from '@/components/pages/map/session/session-unavailable';
import { Loader } from '@/components/ui/loader';
import { sessionSearchSchema } from '@/db/schemas/game-session/validation';
import { useCollectionSync } from '@/hooks/use-collection-sync';
import { joinGameSession } from '@/server/join-session';

export const Route = createFileRoute('/_protected/session/$sessionId')({
  ssr: false,
  validateSearch: sessionSearchSchema,
  loaderDeps: ({ search }) => ({ map: search.map }),
  staleTime: 0,
  beforeLoad: async ({
    context: { auth, trpc, queryClient },
    params: { sessionId },
    search,
  }) => {
    if (!auth) throw redirect({ to: '/login' });
    // Always recheck membership/expiry; a cached session or query parameter grants no access.
    const session = await queryClient.query({
      ...trpc.gameSession.get.queryOptions({ sessionId }),
      staleTime: 0,
    });
    // Only the GM/owner can navigate freely; players and viewers always follow the shared map.
    const isGm = session.role === 'owner' || session.role === 'gm';
    const mapId = isGm
      ? (search.map ?? session.currentMapId)
      : session.currentMapId;
    if (!mapId || !session.maps.some((map) => map.id === mapId))
      throw new Error('Map does not belong to this session');
    await queryClient.query({
      ...trpc.map.getMapById.queryOptions({
        id: mapId,
        includeChunks: false,
      }),
      staleTime: 0,
    });
  },
  onLeave: () => cleanupInactiveMapCollections(undefined),
  component: SessionPage,
  errorComponent: SessionRouteError,
});

function SessionRouteError({ error }: ErrorComponentProps) {
  const { sessionId } = Route.useParams();
  const router = useRouter();
  return (
    <SessionUnavailable
      sessionId={sessionId}
      errorMessage={Error.isError(error) ? error.message : undefined}
      onRetry={async () => {
        await router.invalidate();
      }}
    />
  );
}

function SessionPage() {
  const { sessionId } = Route.useParams();
  return <SessionContent key={sessionId} sessionId={sessionId} />;
}

function SessionContent({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  const { trpc, queryClient, auth } = Route.useRouteContext();
  const search = Route.useSearch();
  const [sessionToolbarOpen, setSessionToolbarOpen] = useState(false);
  const sessionQuery = useQuery({
    ...trpc.gameSession.get.queryOptions({ sessionId }),
    retry: false,
    refetchOnWindowFocus: 'always',
  });
  const {
    mutate: join,
    isSuccess: joined,
    error: joinError,
  } = useMutation({
    mutationFn: (input: { sessionId: string }) =>
      joinGameSession({ data: input }),
    onSuccess: async () => {
      await queryClient.invalidateQueries(
        trpc.gameSession.get.queryOptions({ sessionId })
      );
      await queryClient.invalidateQueries({ queryKey: ['active-session'] });
    },
  });
  const joinStarted = useRef(false);
  useEffect(() => {
    if (joinStarted.current) return;
    joinStarted.current = true;
    join({ sessionId });
  }, [join, sessionId]);

  const session = sessionQuery.data;
  const isGm = session?.role === 'owner' || session?.role === 'gm';
  const mapId = isGm
    ? (search.map ?? session?.currentMapId)
    : session?.currentMapId;
  const sync = useCollectionSync({
    mapId: mapId ?? undefined,
    sessionId,
    enabled:
      joined &&
      !sessionQuery.isError &&
      !joinError &&
      !!session?.maps.some((map) => map.id === mapId),
  });

  const expiresInMs = session?.expiresInMs;
  const sessionUpdatedAt = sessionQuery.dataUpdatedAt;
  useEffect(() => {
    if (expiresInMs === undefined) return;
    // Every successful fetch rearms the check, even if expiresAt did not change.
    const timeout = setTimeout(
      () => {
        void queryClient.invalidateQueries(
          trpc.gameSession.get.queryOptions({ sessionId })
        );
      },
      Math.max(1000, expiresInMs - Math.max(0, Date.now() - sessionUpdatedAt))
    );
    return () => clearTimeout(timeout);
  }, [expiresInMs, sessionUpdatedAt, queryClient, sessionId, trpc]);

  useEffect(() => {
    if (sessionQuery.isError || joinError) {
      void cleanupInactiveMapCollections(undefined);
      return;
    }
    if (mapId && auth)
      cleanupInactiveMapCollections(
        { mapId, userId: auth.user.id },
        auth.user.id
      );
  }, [mapId, auth, sessionQuery.isError, joinError]);

  if (sessionQuery.isError || joinError)
    return (
      <SessionUnavailable
        sessionId={sessionId}
        errorMessage={sessionQuery.error?.message ?? joinError?.message}
        onRetry={async () => {
          const refresh = sessionQuery.refetch();
          join({ sessionId });
          await refresh;
        }}
      />
    );
  if (!joined || !session) return <Loader />;
  if (!mapId || !session.maps.some((map) => map.id === mapId))
    return <p role='alert'>{t`Map does not belong to this session`}</p>;

  return (
    <>
      <CollectionSyncStatus state={sync} />
      <Suspense fallback={<Loader />}>
        <ExistingMapEditor
          id={mapId}
          sessionId={sessionId}
          sessionShowTiles={session.showTiles}
          sessionExpiresAt={session.expiresAt}
          sessionCurrentMapId={session.currentMapId}
          sessionToolbar={sessionToolbarOpen ? 'open' : 'closed'}
          sessionControls={
            isGm && (
              <SessionToolbar
                session={session}
                mapId={mapId}
                open={sessionToolbarOpen}
                onOpenChange={setSessionToolbarOpen}
              />
            )
          }
        />
      </Suspense>
    </>
  );
}
