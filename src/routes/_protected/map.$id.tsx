import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

import MapEditor from '@/components/pages/map/editor';

export const Route = createFileRoute('/_protected/map/$id')({
  beforeLoad: async ({ context: { queryClient, trpc }, params: { id } }) => {
    if (id === '_new') {
      return { id, newMap: true };
    }
    await queryClient.ensureQueryData(trpc.map.getMapById.queryOptions(id));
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

  return <MapEditor map={map} mapId={id} newMap={newMap} />;
}
