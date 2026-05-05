import { createFileRoute, redirect } from '@tanstack/react-router';

import ActionGroup from '@/components/pages/dashboard/user-headbar';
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
        <ActionGroup className='absolute top-2 -left-2' />

        <div className='grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]'>
          <div>
            <div>
              {/*Search Input*/}
              {/*Toogle item types*/}
              {/*Active sorting rules*/}
            </div>
          </div>
          {/*Aside latest activity island*/}
          <aside />
        </div>
      </div>
    </div>
  );
}
