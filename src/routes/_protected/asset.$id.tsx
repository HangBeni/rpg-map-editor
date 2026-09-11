import { createFileRoute, redirect } from '@tanstack/react-router';

import { AssetManipulator } from '@/components/pages/asset/asset-manipulator';

export const Route = createFileRoute('/_protected/asset/$id')({
  loader: async ({ context: { auth, queryClient, trpc }, params: { id } }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }
    const { url } = await queryClient.query(
      trpc.asset.getUrl.queryOptions({ id })
    );
    return { id, imageUrl: url };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { id, imageUrl } = Route.useLoaderData();
  return <AssetManipulator assetId={id} imageUrl={imageUrl} />;
}
