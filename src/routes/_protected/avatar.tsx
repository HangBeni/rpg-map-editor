import { createFileRoute, redirect } from '@tanstack/react-router';

import { AssetManipulator } from '@/components/pages/asset/asset-manipulator';

export const Route = createFileRoute('/_protected/avatar')({
  loader: async ({ context: { auth, queryClient, trpc } }) => {
    if (!auth) {
      throw redirect({ to: '/login' });
    }
    const me = await queryClient.query(trpc.user.me.queryOptions());
    if (!me?.image) {
      throw redirect({ to: '/settings' });
    }
    return { imageUrl: me.image };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { imageUrl } = Route.useLoaderData();
  return <AssetManipulator imageUrl={imageUrl} target={{ type: 'avatar' }} />;
}
