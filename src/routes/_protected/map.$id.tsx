import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

import MapEditor from '@/components/pages/map/editor';

export const Route = createFileRoute('/_protected/map/$id')({
  beforeLoad: async ({ context: { queryClient, trpc }, params: { id } }) => {
    await queryClient.ensureQueryData(
      trpc.tokenTemplate.listForEditor.queryOptions()
    );

    if (id === '_new') {
      return { id, newMap: true };
    }
    await Promise.all([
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
  const { trpc, id, newMap } = Route.useRouteContext();

  const { data: map } = useQuery(
    trpc.map.getMapById.queryOptions(id, {
      enabled: !newMap && !!id,
    })
  );

  return <MapEditor map={map} newMap={newMap} />;
}
