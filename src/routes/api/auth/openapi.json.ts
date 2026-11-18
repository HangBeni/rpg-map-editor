import { createFileRoute } from '@tanstack/react-router';

import { auth } from '@/auth';

const betterAuthOpenApiDocument = await auth.api.generateOpenAPISchema();

export const Route = createFileRoute('/api/auth/openapi/json')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await auth.api.getSession({ headers: request.headers });

        if (!import.meta.env.DEV && !session) {
          return Response.json({ message: 'Unauthorized' }, { status: 401 });
        }

        return Response.json(betterAuthOpenApiDocument);
      },
    },
  },
});
