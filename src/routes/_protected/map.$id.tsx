import { createFileRoute, redirect } from '@tanstack/react-router';

import { getMapNotesCollection } from '@/collections/notes';
import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import { getTokenTemplatesCollection } from '@/collections/token-templates';
import { CollectionSyncStatus } from '@/components/collection-sync-status';
import MapEditor from '@/components/pages/map/editor';
import { ExistingMapEditor } from '@/components/pages/map/existing-map-editor';
import { useCollectionSync } from '@/hooks/use-collection-sync';

export const Route = createFileRoute('/_protected/map/$id')({
  ssr: false,
  beforeLoad: async ({
    context: { auth, queryClient, dbClient, trpc, trpcClient },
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
          dbClient,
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
      dbClient,
      userId: auth.user.id,
    });

    const collectionOptions = {
      mapId: id,
      trpcClient,
      queryClient,
      dbClient,
      userId: auth.user.id,
    };

    const notesCollection = getMapNotesCollection(collectionOptions);
    const tokenInstancesCollection =
      getMapTokenInstancesCollection(collectionOptions);
    const tokenTemplateReferencesCollection =
      getTokenTemplatesCollection(collectionOptions);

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
  component: RouteComponent,
});

function RouteComponent() {
  const { id } = Route.useParams();
  const newMap = id === '_new';
  const sync = useCollectionSync({ mapId: newMap ? undefined : id });

  return (
    <>
      <CollectionSyncStatus state={sync} />
      {newMap ? <MapEditor newMap /> : <ExistingMapEditor id={id} />}
    </>
  );
}
