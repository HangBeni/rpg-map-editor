import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { Navbar } from '@/components/navbar';

export const Route = createFileRoute('/_protected')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    if (!auth) throw redirect({ to: '/login' });
  },
});

function RouteComponent() {
  return (
    <div className='flex min-h-screen flex-col'>
      <Navbar />
      <main className='flex-1'>
        <Outlet />
      </main>
    </div>
  );
}
