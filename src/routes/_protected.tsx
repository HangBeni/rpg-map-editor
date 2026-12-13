import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
} from '@tanstack/react-router';
import { Suspense } from 'react';

import { Navbar } from '@/components/navbar';
import { Loader } from '@/components/ui/loader';
import { getActiveSession } from '@/server/active-session';

export const Route = createFileRoute('/_protected')({
  component: RouteComponent,
  beforeLoad: async ({ context: { auth }, location }) => {
    const guestLink =
      /^\/session\/[^/]+\/?$/.test(location.pathname) &&
      new URLSearchParams(location.searchStr).get('guest') === '1';
    if (!auth && !guestLink) throw redirect({ to: '/login' });
    if (
      auth?.user.isAnonymous &&
      !/^\/session(?:-screen)?\/[^/]+\/?$/.test(location.pathname)
    ) {
      const sessionId = await getActiveSession();
      if (sessionId)
        throw redirect({ to: '/session/$sessionId', params: { sessionId } });
      throw redirect({ to: '/' });
    }
  },
});

function RouteComponent() {
  const { pathname } = useLocation();
  const screen =
    pathname.startsWith('/session-screen/') || pathname.startsWith('/map/');
  const { auth } = Route.useRouteContext();
  return (
    <div className='flex min-h-screen flex-col'>
      {!screen && auth && !auth.user.isAnonymous && <Navbar />}
      <main className='flex-1'>
        <Suspense fallback={<Loader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
