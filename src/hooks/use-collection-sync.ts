import { useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';
import { useState } from 'react';

import { getMapNotesCollection } from '@/collections/notes';
import {
  collectionSyncErrorKey,
  mapPresenceKey,
  templateCollectionKey,
} from '@/collections/query-keys';
import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import { getAudioPeerId } from '@/utils/audio-peer';
import { RefetchChannel } from '@/utils/refetch-channels';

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
  const [refreshError, setRefreshError] = useState<{
    scope: string;
    mapId?: string;
    error: Error;
  }>();
  const scope = JSON.stringify([auth?.user.id, mapId, enabled]);
  const handleEvent = async (
    event: { channel: string | null; key?: string; presence?: string[] },
    currentMapId?: string
  ) => {
    if (!auth || !active) return;
    const pending: Promise<unknown>[] = [];
    const invalidate = (...queryKeys: (readonly unknown[])[]) => {
      pending.push(
        ...queryKeys.map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }, { throwOnError: true })
        )
      );
    };
    if (currentMapId) {
      const options = {
        mapId: currentMapId,
        userId: auth.user.id,
        trpcClient,
        queryClient,
        dbClient,
      };
      const refreshReferences = () =>
        invalidate(templateCollectionKey(auth.user.id, currentMapId));

      const dispatch = (channel: string) => {
        switch (channel) {
          case RefetchChannel.mapTokens(currentMapId):
            pending.push(
              getMapTokenInstancesCollection(options).refresh(event.key)
            );
            if (event.channel !== null && !event.key) refreshReferences();
            break;

          case RefetchChannel.mapNotes(currentMapId):
            pending.push(getMapNotesCollection(options).refresh(event.key));
            break;

          case RefetchChannel.mapTokenReferences(currentMapId):
            refreshReferences();
            break;

          case RefetchChannel.mapDetails(currentMapId):
            invalidate(
              trpc.map.getMapById.pathKey(),
              trpc.map.sharedWith.queryKey(currentMapId)
            );
            if (sessionId)
              invalidate(trpc.gameSession.get.queryKey({ sessionId }));
            break;

          case RefetchChannel.mapChunks(currentMapId):
            invalidate(trpc.map.getChunks.pathKey());
            break;

          case RefetchChannel.mapBuildPlan(currentMapId):
            invalidate(
              trpc.billOfMaterials.get.queryKey({ mapId: currentMapId })
            );
            break;

          case RefetchChannel.mapGmHelpers(currentMapId):
            invalidate(
              trpc.gmHelperNote.listForMap.queryKey({ mapId: currentMapId })
            );
            break;

          case RefetchChannel.mapGmPresentation(currentMapId):
            invalidate(
              sessionId
                ? trpc.gmSessionCue.getState.queryKey({ sessionId })
                : trpc.gmSessionCue.getState.pathKey()
            );
            break;
        }
      };

      if (event.channel === null) {
        // The global template invalidation below also refreshes map references.
        [
          RefetchChannel.mapTokens(currentMapId),
          RefetchChannel.mapNotes(currentMapId),
          RefetchChannel.mapDetails(currentMapId),
          RefetchChannel.mapChunks(currentMapId),
          RefetchChannel.mapBuildPlan(currentMapId),
          RefetchChannel.mapGmHelpers(currentMapId),
          RefetchChannel.mapGmPresentation(currentMapId),
        ].forEach(dispatch);
      } else {
        dispatch(event.channel);
      }
      if (event.presence !== undefined) {
        queryClient.setQueryData(
          mapPresenceKey(auth.user.id, currentMapId),
          event.presence
        );
      }
    }
    if (
      event.channel === null ||
      event.channel === RefetchChannel.tokenTemplateList
    ) {
      invalidate(
        templateCollectionKey(auth.user.id),
        trpc.tokenTemplate.list.pathKey()
      );
    }
    if (event.channel === null || event.channel === RefetchChannel.mapList) {
      invalidate(trpc.map.list.pathKey());
    }
    if (
      event.channel === null ||
      event.channel === RefetchChannel.mapSharedWith
    ) {
      invalidate(trpc.map.sharedWith.pathKey());
    }
    if (
      event.channel === null ||
      event.channel === RefetchChannel.sessionDiscovery
    ) {
      invalidate(trpc.gameSession.list.pathKey(), ['active-session']);
      if (sessionId && event.channel === RefetchChannel.sessionDiscovery)
        invalidate(trpc.gameSession.get.queryKey({ sessionId }));
    }
    if (
      event.channel === null ||
      event.channel === RefetchChannel.tileLibrary
    ) {
      invalidate(
        trpc.tileDefinition.list.pathKey(),
        trpc.tileDefinition.sharedWith.pathKey(),
        ...(event.channel === RefetchChannel.tileLibrary
          ? [trpc.map.getChunks.pathKey(), trpc.map.getMapById.pathKey()]
          : [])
      );
    }
    try {
      await Promise.all(pending);
      if (event.channel === null)
        setRefreshError((previous) =>
          previous?.scope === scope && previous.mapId === currentMapId
            ? undefined
            : previous
        );
    } catch (error) {
      setRefreshError({
        scope,
        mapId: currentMapId,
        error:
          error instanceof Error
            ? error
            : new Error('Collection refresh failed'),
      });
    }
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
        void (async () => {
          await dbClient.cleanup();
          if (mapId)
            queryClient.removeQueries({
              queryKey: mapPresenceKey(auth?.user.id, mapId),
            });
          if (sessionId)
            await queryClient.invalidateQueries({
              queryKey: trpc.gameSession.get.queryKey({ sessionId }),
            });
          else
            await queryClient.resetQueries({
              queryKey: trpc.map.getMapById.pathKey(),
            });
        })().catch(console.error);
      },
    }
  );
  const mapSubscription = useSubscription(mapOptions);
  return {
    error: active
      ? (confirmationError ??
        (refreshError?.scope === scope ? refreshError.error : null) ??
        mapSubscription.error)
      : null,
    connecting: active && mapSubscription.status === 'connecting',
    retry: () => {
      if (active) mapSubscription.reset();
    },
  };
}
