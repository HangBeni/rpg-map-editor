import { useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, createFileRoute, redirect } from '@tanstack/react-router';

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
import MapEditor from '@/components/pages/map/editor';
import { Loader } from '@/components/ui/loader';
import { useRefetchQuery } from '@/hooks/use-refetch-bus';
import { RefetchChannel } from '@/utils/refetch-channels';

function cleanupInactiveMapCollections(
  keep: { mapId: string; userId: string } | undefined
) {
  cleanupMapNotesCollectionsExcept(keep);
  cleanupMapTokenInstancesCollectionsExcept(keep);
  cleanupMapTokenTemplateReferencesCollectionsExcept(keep);
}

export const Route = createFileRoute('/_protected/map/$id')({
  ssr: false,
  loader: async ({ context: { auth, queryClient, trpc }, params: { id } }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }

    const tokenTemplatesQuery = queryClient.query(
      trpc.tokenTemplate.listForEditor.queryOptions()
    );

    if (id === '_new') {
      await tokenTemplatesQuery;
      return { id, newMap: true };
    }

    const collectionOptions = {
      mapId: id,
      queryClient,
      trpc,
      userId: auth.user.id,
    };
    const notesCollection = getMapNotesCollection(collectionOptions);
    const tokenInstancesCollection =
      getMapTokenInstancesCollection(collectionOptions);
    const tokenTemplateReferencesCollection =
      getMapTokenTemplateReferencesCollection(collectionOptions);

    await Promise.all([
      tokenTemplatesQuery,
      queryClient.query(trpc.map.getMapById.queryOptions(id)),
      notesCollection.preload(),
      tokenInstancesCollection.preload(),
      tokenTemplateReferencesCollection.preload(),
    ]);
    return { newMap: false, id };
  },
  onEnter: ({ context: { auth }, params: { id } }) => {
    cleanupInactiveMapCollections(
      auth && id !== '_new' ? { mapId: id, userId: auth.user.id } : undefined
    );
  },
  onStay: ({ context: { auth }, params: { id } }) => {
    cleanupInactiveMapCollections(
      auth && id !== '_new' ? { mapId: id, userId: auth.user.id } : undefined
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

function ExistingMapEditor({ id }: { id: string }) {
  const { trpc } = Route.useRouteContext();
  const { data: map } = useSuspenseQuery(trpc.map.getMapById.queryOptions(id));

  useRefetchQuery(
    RefetchChannel.mapDetails(id),
    trpc.map.getMapById.queryKey(id)
  );
  useRefetchQuery(
    RefetchChannel.mapDetails(id),
    trpc.map.sharedWith.queryKey(id)
  );

  return (
    <ClientOnly fallback={<Loader />}>
      <MapEditor map={map} />
    </ClientOnly>
  );
}
