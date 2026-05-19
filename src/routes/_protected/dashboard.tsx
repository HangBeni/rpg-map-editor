import { createFileRoute, redirect } from '@tanstack/react-router';

import ActionGroup from '@/components/pages/dashboard/action-group';
import ItemBrowser from '@/components/pages/dashboard/item-browser';
import { getUserQueryOptions } from '@/utils/auth-utils';

export const Route = createFileRoute('/_protected/dashboard')({
  beforeLoad: async ({ context: { queryClient } }) => {
    const auth = await queryClient.ensureQueryData(getUserQueryOptions());
    if (!auth?.user) {
      throw redirect({ to: '/login' });
    }
    return { auth };
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <div className='rounded-3xl p-4 sm:p-6'>
      <div className='relative flex w-full flex-col gap-6'>
        <ActionGroup className='sticky top-2 -left-2 z-20 sm:absolute' />

        <div className='grid gap-4 xl:grid-cols-[minmax(0,4fr)_minmax(300px,1fr)]'>
          <div className='col-span-full'>
            <div>
              {/*Search Input*/}
              {/*Toogle item types*/}
              {/*Active sorting rules*/}
            </div>
          </div>
          <ItemBrowser />
          {/*Aside latest activity island*/}
          <aside />
        </div>
      </div>
    </div>
  );
}
