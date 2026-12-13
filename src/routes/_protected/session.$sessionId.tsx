import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import {
  createFileRoute,
  redirect,
  useRouter,
  type ErrorComponentProps,
} from '@tanstack/react-router';
import { TRPCClientError } from '@trpc/client';
import { useEffect, useState } from 'react';

import { preloadMapEditorCollections } from '@/collections/map-editor';
import { CollectionSyncStatus } from '@/components/collection-sync-status';
import { ExistingMapEditor } from '@/components/pages/map/existing-map-editor';
import { GuestOnboarding } from '@/components/pages/map/session/guest-onboarding';
import { SessionToolbar } from '@/components/pages/map/session/session-toolbar';
import { SessionUnavailable } from '@/components/pages/map/session/session-unavailable';
import { Loader } from '@/components/ui/loader';
import { sessionSearchSchema } from '@/db/schemas/game-session/validation';
import { useCollectionSync } from '@/hooks/use-collection-sync';
import { joinGameSession } from '@/server/join-session';
import '@/styles/session.css';

export const Route = createFileRoute('/_protected/session/$sessionId')({
  validateSearch: sessionSearchSchema,
  beforeLoad: async ({
    context: { auth, trpc, trpcClient, queryClient, dbClient },
    params: { sessionId },
    search,
    preload,
  }) => {
    // Signed-in users are never guests; drop the param so the shared URL stays clean.
    if (auth && !auth.user.isAnonymous && search.guest === 1)
      throw redirect({
        to: '/session/$sessionId',
        params: { sessionId },
        search: { map: search.map },
      });
    if (!auth) {
      if (search.guest === 1) return { guestOnboarding: true };
      throw redirect({ to: '/login' });
    }
    // Always recheck membership/expiry; a cached session or query parameter grants no access.
    // A guest on a guest link who is not a member of this session sees the onboarding screen.
    const sessionOptions = trpc.gameSession.get.queryOptions(
      { sessionId },
      { staleTime: 0 }
    );
    const session = await queryClient
      .query(sessionOptions)
      .catch((error: unknown) => {
        const code =
          error instanceof TRPCClientError ? error.data?.code : undefined;
        if (
          auth.user.isAnonymous &&
          search.guest === 1 &&
          (code === 'FORBIDDEN' || code === 'UNAUTHORIZED')
        )
          return undefined;
        throw error;
      });
    if (session === undefined) return { guestOnboarding: true };
    const redirectToSharedMap = () =>
      redirect({
        to: '/session/$sessionId',
        params: { sessionId },
        search: {},
        replace: true,
      });
    // A GM's bookmarked map may have been removed since the link was copied.
    const isGm = session.role === 'owner' || session.role === 'gm';
    if (
      isGm &&
      search.map &&
      session.currentMapId &&
      !session.maps.some((map) => map.id === search.map)
    )
      throw redirectToSharedMap();
    // Hover preloads must not join, renew activity, or change the active-session cookie.
    if (!preload) {
      await joinGameSession({ data: { sessionId } });
      await queryClient.invalidateQueries({ queryKey: ['active-session'] });
    }
    // Only the GM/owner can navigate freely; players and viewers always follow the shared map.
    const mapId = isGm
      ? (search.map ?? session.currentMapId)
      : session.currentMapId;
    if (!mapId || !session.maps.some((map) => map.id === mapId))
      throw new Error('Map does not belong to this session');

    try {
      await queryClient.query(
        trpc.map.getMapById.queryOptions({
          id: mapId,
          includeChunks: false,
        })
      );
      if (!preload) {
        await preloadMapEditorCollections({
          mapId,
          userId: auth.user.id,
          trpcClient,
          queryClient,
          dbClient,
        });
      }
    } catch (error) {
      const code =
        error instanceof TRPCClientError ? error.data?.code : undefined;
      if (
        isGm &&
        search.map === mapId &&
        (code === 'NOT_FOUND' || code === 'FORBIDDEN')
      ) {
        const latestSession = await queryClient.query(sessionOptions);
        if (
          latestSession.currentMapId &&
          !latestSession.maps.some((map) => map.id === mapId)
        )
          throw redirectToSharedMap();
      }
      throw error;
    }
    return { guestOnboarding: false };
  },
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
  const { guestOnboarding, auth } = Route.useRouteContext();
  if (guestOnboarding)
    return (
      <GuestOnboarding
        sessionId={sessionId}
        hasGuestSession={!!auth?.user.isAnonymous}
      />
    );
  return <SessionContent key={sessionId} sessionId={sessionId} />;
}

function SessionContent({ sessionId }: { sessionId: string }) {
  const { t } = useLingui();
  const { trpc, queryClient, dbClient } = Route.useRouteContext();
  const { map: requestedMapId } = Route.useSearch();
  const [sessionToolbarOpen, setSessionToolbarOpen] = useState(false);
  const sessionQuery = useQuery(
    trpc.gameSession.get.queryOptions(
      { sessionId },
      {
        refetchOnWindowFocus: 'always',
      }
    )
  );

  const session = sessionQuery.data;
  const isGm = session?.role === 'owner' || session?.role === 'gm';
  const hasRequestedMap = !!session?.maps.some(
    (map) => map.id === requestedMapId
  );
  const mapId =
    isGm && hasRequestedMap ? requestedMapId : session?.currentMapId;
  const sync = useCollectionSync({
    mapId: mapId ?? undefined,
    sessionId,
    enabled:
      !sessionQuery.isError && !!session?.maps.some((map) => map.id === mapId),
  });

  const expiresInMs = session?.expiresInMs;
  const sessionUpdatedAt = sessionQuery.dataUpdatedAt;
  useEffect(() => {
    if (expiresInMs === undefined) return;
    // Every successful fetch rearms the check, even if expiresAt did not change.
    const timeout = setTimeout(
      async () => {
        await queryClient.invalidateQueries(
          trpc.gameSession.get.queryOptions({ sessionId })
        );
      },
      Math.max(1000, expiresInMs - Math.max(0, Date.now() - sessionUpdatedAt))
    );
    return () => clearTimeout(timeout);
  }, [expiresInMs, sessionUpdatedAt, queryClient, sessionId, trpc]);

  const accessDenied =
    sessionQuery.error?.data?.code === 'FORBIDDEN' ||
    sessionQuery.error?.data?.code === 'UNAUTHORIZED';
  useEffect(() => {
    if (accessDenied) void dbClient.cleanup().catch(console.error);
  }, [dbClient, accessDenied]);

  if (sessionQuery.isError)
    return (
      <SessionUnavailable
        sessionId={sessionId}
        errorMessage={sessionQuery.error.message}
        onRetry={async () => {
          await sessionQuery.refetch();
        }}
      />
    );
  if (!session) return <Loader />;
  if (!mapId || !session.maps.some((map) => map.id === mapId))
    return <p role='alert'>{t`Map does not belong to this session`}</p>;

  return (
    <>
      <CollectionSyncStatus state={sync} />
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
    </>
  );
}
