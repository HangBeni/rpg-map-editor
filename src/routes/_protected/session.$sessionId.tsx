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
import { getMapNotesCollection } from '@/collections/notes';
import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import { getMapTokenTemplateReferencesCollection } from '@/collections/token-template-references';
import { getTokenTemplatesCollection } from '@/collections/token-templates';
import { subscribeCollection } from '@/collections/utils/subscribe';
import { ExistingMapEditor } from '@/components/pages/map/existing-map-editor';
import { SessionToolbar } from '@/components/pages/map/session-toolbar';
import { SessionUnavailable } from '@/components/pages/map/session-unavailable';
import { Loader } from '@/components/ui/loader';
import { sessionSearchSchema } from '@/db/schemas/game-session/validation';
import { joinGameSession } from '@/server/join-session';
import { RefetchChannel } from '@/utils/refetch-channels';

export const Route = createFileRoute('/_protected/session/$sessionId')({
  ssr: false,
  validateSearch: sessionSearchSchema,
  loaderDeps: ({ search }) => ({ map: search.map }),
  staleTime: 0,
  loader: async ({
    context: { auth, trpcClient, trpc, queryClient },
    params: { sessionId },
    deps,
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
      ? (deps.map ?? session.currentMapId)
      : session.currentMapId;
    if (!mapId || !session.maps.some((map) => map.id === mapId))
      throw new Error('Map does not belong to this session');
    const options = { mapId, userId: auth.user.id, trpcClient };
    await Promise.all([
      queryClient.query({
        ...trpc.map.getMapById.queryOptions({
          id: mapId,
          includeChunks: false,
        }),
        staleTime: 0,
      }),
      ...(isGm
        ? [
            getTokenTemplatesCollection({
              trpcClient,
              userId: auth.user.id,
            }).preload(),
          ]
        : []),
      getMapTokenInstancesCollection(options).preload(),
      getMapNotesCollection(options).preload(),
      getMapTokenTemplateReferencesCollection(options).preload(),
    ]);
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
      errorMessage={error instanceof Error ? error.message : undefined}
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
  const { trpc, trpcClient, queryClient, auth } = Route.useRouteContext();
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
  useEffect(() => {
    if (!mapId) return;
    const subscription = subscribeCollection(
      trpcClient,
      mapId,
      RefetchChannel.mapDetails(mapId),
      () => {
        void queryClient.invalidateQueries(
          trpc.gameSession.get.queryOptions({ sessionId })
        );
      }
    );
    return () => subscription.unsubscribe();
  }, [mapId, queryClient, sessionId, trpc, trpcClient]);

  const expiresInMs = session?.expiresInMs;
  const sessionUpdatedAt = sessionQuery.dataUpdatedAt;
  useEffect(() => {
    if (expiresInMs === undefined) return;
    // Use the database's remaining lifetime so client clock skew cannot fire early.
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
    if (mapId && auth)
      cleanupInactiveMapCollections(
        { mapId, userId: auth.user.id },
        auth.user.id
      );
  }, [mapId, auth]);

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
  );
}
