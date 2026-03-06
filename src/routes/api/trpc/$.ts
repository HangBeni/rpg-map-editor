import { createFileRoute } from '@tanstack/react-router';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';

import { createContext } from '@/trpc/init';
import { appRouter as router } from '@/trpc/routers';

const handler = ({ request: req }: { request: Request }) =>
  fetchRequestHandler({ endpoint: '/api/trpc', req, router, createContext });

export const Route = createFileRoute('/api/trpc/$')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
    },
  },
});
