import {
  createFileRoute,
  Outlet,
  redirect,
  useLocation,
} from '@tanstack/react-router';

import { Navbar } from '@/components/navbar';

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
        <Outlet />
      </main>
    </div>
  );
}
