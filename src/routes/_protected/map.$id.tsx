import { useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, createFileRoute, redirect } from '@tanstack/react-router';
import { useEffect } from 'react';

import {
  cleanupMapNotesCollectionsExcept,
  getMapNotesCollection,
} from '@/collections/notes';
import {
  cleanupMapTokenInstancesCollectionsExcept,
  getMapTokenInstancesCollection,
} from '@/collections/token-instances';
import {
  cleanupMapTokenTemplateReferencesCollectionsExcept,
  getMapTokenTemplateReferencesCollection,
} from '@/collections/token-template-references';
import {
  cleanupTokenTemplatesCollectionsExcept,
  getTokenTemplatesCollection,
} from '@/collections/token-templates';
import { subscribeCollection } from '@/collections/utils/subscribe';
import MapEditor from '@/components/pages/map/editor';
import { Loader } from '@/components/ui/loader';
import { RefetchChannel } from '@/utils/refetch-channels';

/**
 * Destroy all cached map collections except the one for the map being
 * opened.
 *
 * Called on route enter (keep the incoming map, drop the previous one) and
 * on route leave (drop everything) so each map's SSE listeners and
 * in-memory rows are released as soon as the editor is no longer showing it.
 *
 * @param keep The user+map whose map-scoped collections stay alive, or
 *        undefined to drop all of them.
 * @param userId The user whose token templates collection stays alive, or
 *        undefined to drop it.
 */
function cleanupInactiveMapCollections(
  keep: { mapId: string; userId: string } | undefined,
  userId?: string
) {
  cleanupMapNotesCollectionsExcept(keep);
  cleanupMapTokenInstancesCollectionsExcept(keep);
  cleanupMapTokenTemplateReferencesCollectionsExcept(keep);
  cleanupTokenTemplatesCollectionsExcept(userId);
}

export const Route = createFileRoute('/_protected/map/$id')({
  ssr: false,
  loader: async ({
    context: { auth, queryClient, trpc, trpcClient },
    params: { id },
  }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }

    const tokenTemplatesCollection = getTokenTemplatesCollection({
      trpcClient,
      userId: auth.user.id,
    });

    if (id === '_new') {
      await tokenTemplatesCollection.preload();
      return { id, newMap: true };
    }

    const collectionOptions = {
      mapId: id,
      trpcClient,
      userId: auth.user.id,
    };
    const notesCollection = getMapNotesCollection(collectionOptions);
    const tokenInstancesCollection =
      getMapTokenInstancesCollection(collectionOptions);
    const tokenTemplateReferencesCollection =
      getMapTokenTemplateReferencesCollection(collectionOptions);

    const [, selectedMap] = await Promise.all([
      tokenTemplatesCollection.preload(),
      queryClient.query(
        trpc.map.getMapById.queryOptions({ id, includeChunks: false })
      ),
      notesCollection.preload(),
      tokenInstancesCollection.preload(),
      tokenTemplateReferencesCollection.preload(),
    ]);
    if (
      selectedMap &&
      !selectedMap.public &&
      selectedMap.ownerId !== auth.user.id
    ) {
      const firstView = await trpcClient.map.markViewed.mutate(id);
      if (firstView) {
        void queryClient.invalidateQueries({
          queryKey: trpc.map.list.pathKey(),
        });
      }
    }
    return { newMap: false, id };
  },
  onEnter: ({ context: { auth }, params: { id } }) => {
    cleanupInactiveMapCollections(
      auth && id !== '_new' ? { mapId: id, userId: auth.user.id } : undefined,
      auth?.user.id
    );
  },
  onStay: ({ context: { auth }, params: { id } }) => {
    cleanupInactiveMapCollections(
      auth && id !== '_new' ? { mapId: id, userId: auth.user.id } : undefined,
      auth?.user.id
    );
  },
  onLeave: () => {
    cleanupInactiveMapCollections(undefined);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { id, newMap } = Route.useLoaderData();

  if (newMap) {
    return <MapEditor newMap />;
  }

  return <ExistingMapEditor id={id} />;
}

function ExistingMapEditor({ id: mapId }: { id: string }) {
  const { queryClient, trpc, trpcClient } = Route.useRouteContext();
  const { data: map } = useSuspenseQuery(
    trpc.map.getMapById.queryOptions({ id: mapId, includeChunks: false })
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
      <MapEditor key={mapId} map={map} />
    </ClientOnly>
  );
}
