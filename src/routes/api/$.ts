import { createFileRoute } from '@tanstack/react-router';
import { createOpenApiFetchHandler } from 'trpc-to-openapi';

import { createContext } from '@/trpc/init';
import { openApiRouter as router } from '@/trpc/openapi';

const handler = async ({ request: req }: { request: Request }) => {
  if (
    req.method !== 'GET' &&
    req.method !== 'HEAD' &&
    req.headers.get('content-type')?.includes('application/json')
  ) {
    // trpc-to-openapi throws on an empty body with a JSON content-type. Normalize it to {}.
    if ((await req.clone().text()) === '') {
      req = new Request(req.url, {
        method: req.method,
        headers: req.headers,
        body: '{}',
      });
    }
  }
  return createOpenApiFetchHandler({
    endpoint: '/api',
    req,
    router,
    createContext,
  });
};

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      GET: handler,
      POST: handler,
      PUT: handler,
      PATCH: handler,
      DELETE: handler,
    },
  },
});
