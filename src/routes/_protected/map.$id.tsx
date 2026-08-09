import { useSuspenseQuery } from '@tanstack/react-query';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';

import MapEditor from '@/components/pages/map/editor';
import { Loader } from '@/components/ui/loader';

export const Route = createFileRoute('/_protected/map/$id')({
  loader: async ({ context: { queryClient, trpc }, params: { id } }) => {
    const tokenTemplatesQuery = queryClient.ensureQueryData(
      trpc.tokenTemplate.listForEditor.queryOptions()
    );

    if (id === '_new') {
      await tokenTemplatesQuery;
      return { id, newMap: true };
    }
    await Promise.all([
      tokenTemplatesQuery,
      queryClient.ensureQueryData(trpc.map.getMapById.queryOptions(id)),
      queryClient.ensureQueryData(
        trpc.token.listByMap.queryOptions({ mapId: id })
      ),
    ]);
    return { newMap: false, id };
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

  return (
    <ClientOnly fallback={<Loader />}>
      <MapEditor map={map} />
    </ClientOnly>
  );
}
