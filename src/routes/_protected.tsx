import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
} from '@tanstack/react-router';
import { Suspense } from 'react';

import { Navbar } from '@/components/navbar';
import { Loader } from '@/components/ui/loader';

export const Route = createFileRoute('/_protected')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    if (!auth) throw redirect({ to: '/login' });
  },
});

function RouteComponent() {
  const screen = useLocation().pathname.startsWith('/session-screen/');
  return (
    <div className='flex min-h-screen flex-col'>
      {!screen && <Navbar />}
      <main className='flex-1'>
        <Suspense fallback={<Loader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
