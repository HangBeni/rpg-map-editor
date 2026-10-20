import { createFileRoute, redirect } from '@tanstack/react-router';
import { Suspense } from 'react';

import { cleanupInactiveMapCollections } from '@/collections/map-editor';
import { getMapNotesCollection } from '@/collections/notes';
import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import { getMapTokenTemplateReferencesCollection } from '@/collections/token-template-references';
import { getTokenTemplatesCollection } from '@/collections/token-templates';
import { CollectionSyncStatus } from '@/components/collection-sync-status';
import MapEditor from '@/components/pages/map/editor';
import { ExistingMapEditor } from '@/components/pages/map/existing-map-editor';
import { Loader } from '@/components/ui/loader';
import { useCollectionSync } from '@/hooks/use-collection-sync';

export const Route = createFileRoute('/_protected/map/$id')({
  ssr: false,
  beforeLoad: async ({
    context: { auth, queryClient, trpc, trpcClient },
    params: { id },
    preload,
  }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }

    if (id === '_new') {
      if (!preload) {
        await getTokenTemplatesCollection({
          trpcClient,
          queryClient,
          userId: auth.user.id,
        }).preload();
      }
      return;
    }

    const selectedMap = await queryClient.query(
      trpc.map.getMapById.queryOptions({ id, includeChunks: false })
    );
    // beforeLoad runs separately for navigation, even while a hover is loading.
    // Only navigation preloads collections or records a map as viewed.
    if (preload) return;

    if (selectedMap?.kind === 'play' && selectedMap.sessionId) {
      throw redirect({
        to: '/session/$sessionId',
        params: { sessionId: selectedMap.sessionId },
        search: { map: id },
      });
    }

    const tokenTemplatesCollection = getTokenTemplatesCollection({
      trpcClient,
      queryClient,
      userId: auth.user.id,
    });

    const collectionOptions = {
      mapId: id,
      trpcClient,
      queryClient,
      userId: auth.user.id,
    };

    const notesCollection = getMapNotesCollection(collectionOptions);
    const tokenInstancesCollection =
      getMapTokenInstancesCollection(collectionOptions);
    const tokenTemplateReferencesCollection =
      getMapTokenTemplateReferencesCollection(collectionOptions);

    await Promise.all([
      tokenTemplatesCollection.preload(),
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
  },
  loader: ({ params: { id } }) => ({ newMap: id === '_new', id }),
  onEnter: async ({ context: { auth }, params: { id } }) => {
    await cleanupInactiveMapCollections(
      auth && id !== '_new' ? { mapId: id, userId: auth.user.id } : undefined,
      auth?.user.id
    );
  },
  onStay: async ({ context: { auth }, params: { id } }) => {
    await cleanupInactiveMapCollections(
      auth && id !== '_new' ? { mapId: id, userId: auth.user.id } : undefined,
      auth?.user.id
    );
  },
  onLeave: async () => {
    await cleanupInactiveMapCollections(undefined);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { id, newMap } = Route.useLoaderData();
  const sync = useCollectionSync({ mapId: newMap ? undefined : id });

  return (
    <>
      <CollectionSyncStatus state={sync} />
      <Suspense fallback={<Loader />}>
        {newMap ? <MapEditor newMap /> : <ExistingMapEditor id={id} />}
      </Suspense>
    </>
  );
}
