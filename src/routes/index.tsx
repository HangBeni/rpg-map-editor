import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  beforeLoad: async ({ context: { auth } }) => {
    if (!auth) throw redirect({ to: '/login' });
    throw redirect({ to: '/dashboard' });
  },
});
