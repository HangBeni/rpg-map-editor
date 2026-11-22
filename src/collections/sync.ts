import { getMapNotesCollection } from '@/collections/notes';
import {
  mapPresenceKey,
  templateCollectionKey,
} from '@/collections/query-keys';
import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import type { RouterAppContext } from '@/router';
import { dispatchRefetch, RefetchChannel } from '@/utils/refetch-channels';

type SyncEvent = { channel: string | null; key?: string; presence?: string[] };

export async function clearRevokedCollections({
  userId,
  mapId,
  sessionId,
  trpc,
  queryClient,
  dbClient,
}: Pick<RouterAppContext, 'trpc' | 'queryClient' | 'dbClient'> & {
  userId?: string;
  mapId?: string;
  sessionId?: string;
}) {
  try {
    await dbClient.cleanup();
  } finally {
    queryClient.removeQueries({ queryKey: ['collection'] });
    if (mapId)
      queryClient.removeQueries({ queryKey: mapPresenceKey(userId, mapId) });
    if (sessionId)
      await queryClient.invalidateQueries({
        queryKey: trpc.gameSession.get.queryKey({ sessionId }),
      });
    else
      await queryClient.resetQueries({
        queryKey: trpc.map.getMapById.pathKey(),
      });
  }
}

export async function refreshCollections({
  event,
  currentMapId,
  sessionId,
  userId,
  trpc,
  trpcClient,
  queryClient,
  dbClient,
}: Pick<
  RouterAppContext,
  'trpc' | 'trpcClient' | 'queryClient' | 'dbClient'
> & {
  event: SyncEvent;
  currentMapId?: string;
  sessionId?: string;
  userId: string;
}) {
  const pending: Promise<unknown>[] = [];
  const invalidate = (...queryKeys: (readonly unknown[])[]) => {
    pending.push(
      ...queryKeys.map((queryKey) =>
        queryClient.invalidateQueries({ queryKey }, { throwOnError: true })
      )
    );
  };
  const handlers: Record<string, () => void> = {
    [RefetchChannel.tokenTemplateList]: () =>
      invalidate(
        templateCollectionKey(userId),
        trpc.tokenTemplate.list.pathKey()
      ),
    [RefetchChannel.mapList]: () =>
      invalidate(
        trpc.map.list.pathKey(),
        trpc.billOfMaterials.search.pathKey()
      ),
    [RefetchChannel.bomSearch]: () => {
      if (event.channel !== null)
        invalidate(trpc.billOfMaterials.search.pathKey());
    },
    [RefetchChannel.mapSharedWith]: () =>
      invalidate(trpc.map.sharedWith.pathKey()),
    [RefetchChannel.sessionDiscovery]: () => {
      invalidate(trpc.gameSession.list.pathKey(), ['active-session']);
      if (sessionId && event.channel !== null)
        invalidate(trpc.gameSession.get.queryKey({ sessionId }));
    },
    [RefetchChannel.tileLibrary]: () => {
      invalidate(
        trpc.tileDefinition.list.pathKey(),
        trpc.tileDefinition.sharedWith.pathKey(),
        ...(event.channel !== null
          ? [trpc.map.getChunks.pathKey(), trpc.map.getMapById.pathKey()]
          : [])
      );
    },
  };
  if (currentMapId) {
    const options = {
      mapId: currentMapId,
      userId,
      trpcClient,
      queryClient,
      dbClient,
    };
    const refreshReferences = () =>
      invalidate(templateCollectionKey(userId, currentMapId));

    Object.assign(handlers, {
      [RefetchChannel.mapTokens(currentMapId)]: () => {
        pending.push(
          getMapTokenInstancesCollection(options).refresh(event.key)
        );
        if (event.channel !== null && !event.key) refreshReferences();
      },
      [RefetchChannel.mapNotes(currentMapId)]: () => {
        pending.push(getMapNotesCollection(options).refresh(event.key));
      },
      [RefetchChannel.mapTokenReferences(currentMapId)]: () => {
        // A reset also invalidates the parent template collection key.
        if (event.channel !== null) refreshReferences();
      },
      [RefetchChannel.mapDetails(currentMapId)]: () => {
        invalidate(
          trpc.map.getMapById.pathKey(),
          ...(event.channel === null
            ? []
            : [trpc.map.sharedWith.queryKey(currentMapId)])
        );
        if (sessionId) invalidate(trpc.gameSession.get.queryKey({ sessionId }));
      },
      [RefetchChannel.mapChunks(currentMapId)]: () =>
        invalidate(trpc.map.getChunks.pathKey()),
      [RefetchChannel.mapBuildPlan(currentMapId)]: () =>
        invalidate(trpc.billOfMaterials.get.queryKey({ mapId: currentMapId })),
      [RefetchChannel.mapGmHelpers(currentMapId)]: () =>
        invalidate(
          trpc.gmHelperNote.listForMap.queryKey({ mapId: currentMapId })
        ),
      [RefetchChannel.mapGmPresentation(currentMapId)]: () =>
        invalidate(
          sessionId
            ? trpc.gmSessionCue.getState.queryKey({ sessionId })
            : trpc.gmSessionCue.getState.pathKey()
        ),
    });
    if (event.presence !== undefined) {
      queryClient.setQueryData(
        mapPresenceKey(userId, currentMapId),
        event.presence
      );
    }
  }
  dispatchRefetch(event.channel, handlers);
  await Promise.all(pending);
}
