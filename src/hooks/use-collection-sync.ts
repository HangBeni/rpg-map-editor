import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';

import { collectionSyncErrorKey } from '@/collections/query-keys';
import {
  clearRevokedCollections,
  refreshCollections,
} from '@/collections/sync';
import { useRefreshError } from '@/hooks/use-refresh-error';
import { getAudioPeerId } from '@/utils/audio-peer';

export function useCollectionSync({
  mapId,
  sessionId,
  enabled = true,
}: {
  mapId?: string;
  sessionId?: string;
  enabled?: boolean;
} = {}) {
  const { auth, trpc, trpcClient, queryClient, dbClient } = useRouteContext({
    from: '/_protected',
  });
  const active = enabled && !!auth;
  const { data: confirmationErrors } = useQuery<Record<string, unknown>>({
    queryKey: collectionSyncErrorKey(auth?.user.id, mapId),
    queryFn: () => ({}),
    enabled: false,
    placeholderData: undefined,
  });
  const confirmationError = Object.values(confirmationErrors ?? {}).find(
    (error) => !!error
  );
  const scope = JSON.stringify([auth?.user.id, mapId, sessionId, enabled]);
  const refresh = useRefreshError(scope);
  const handleEvent = async (
    event: { channel: string | null; key?: string; presence?: string[] },
    currentMapId?: string
  ) => {
    if (!auth || !active) return;
    await refresh.track(event.channel === null, () =>
      refreshCollections({
        event,
        currentMapId,
        sessionId,
        userId: auth.user.id,
        trpc,
        trpcClient,
        queryClient,
        dbClient,
      })
    );
  };

  const mapOptions = trpc.sync.listen.subscriptionOptions(
    { mapId, clientId: getAudioPeerId() },
    {
      enabled: active,
      onData: (event) => {
        void handleEvent(event, mapId);
      },
      onError: (error) => {
        if (
          error.data?.code !== 'FORBIDDEN' &&
          error.data?.code !== 'UNAUTHORIZED'
        )
          return;
        void clearRevokedCollections({
          userId: auth?.user.id,
          mapId,
          sessionId,
          trpc,
          queryClient,
          dbClient,
        }).catch(console.error);
      },
    }
  );
  const mapSubscription = useSubscription(mapOptions);
  return {
    error: active
      ? (confirmationError ?? refresh.error ?? mapSubscription.error)
      : null,
    connecting: active && mapSubscription.status === 'connecting',
    retry: () => {
      if (active) mapSubscription.reset();
    },
  };
}
