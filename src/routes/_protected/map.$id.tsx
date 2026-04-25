import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_protected/map/$id')({
  beforeLoad: async ({ context: { queryClient, trpc }, params: { id } }) => {
    if (id === '_new') {
      return { newMap: true };
    }
    queryClient.ensureQueryData(trpc.map.getMapById.queryOptions(id));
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
  return (
    <div>
      Hello "/_protected/map/$id"! {map?.map.name ?? <Trans>New</Trans>}
      <div>{/*TODO: Map editor*/}</div>
    </div>
  );
}
