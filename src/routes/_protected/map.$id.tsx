import { createFileRoute, redirect } from '@tanstack/react-router';

import { cleanupInactiveMapCollections } from '@/collections/map-editor';
import { getMapNotesCollection } from '@/collections/notes';
import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import { getMapTokenTemplateReferencesCollection } from '@/collections/token-template-references';
import { getTokenTemplatesCollection } from '@/collections/token-templates';
import MapEditor from '@/components/pages/map/editor';
import { ExistingMapEditor } from '@/components/pages/map/existing-map-editor';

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
    if (selectedMap?.kind === 'play' && selectedMap.sessionId) {
      throw redirect({
        to: '/session/$sessionId',
        params: { sessionId: selectedMap.sessionId },
        search: { map: id },
      });
    }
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

  if (newMap) {
    return <MapEditor newMap />;
  }

  return <ExistingMapEditor id={id} />;
}
