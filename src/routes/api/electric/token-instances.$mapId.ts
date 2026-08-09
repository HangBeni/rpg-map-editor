import { createFileRoute } from '@tanstack/react-router';

import { auth } from '@/auth';
import { getMapAccessRole } from '@/db/access';
import { tokenInstanceListSchema } from '@/db/schemas/token-instance/validation';
import { proxyElectricShape } from '@/electric/proxy';
import { getTokenInstanceShapeDefinition } from '@/electric/token-instance-shape';

function privateResponse(body: string, status: number) {
  return new Response(body, {
    status,
    headers: {
      'cache-control': 'private, no-store',
      vary: 'Cookie',
    },
  });
}

const handleTokenInstanceShape = async ({
  request,
  params,
}: {
  request: Request;
  params: { mapId: string };
}) => {
  const session = await auth.api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true },
  });
  if (!session) {
    return privateResponse('Unauthorized', 401);
  }

  const mapId = tokenInstanceListSchema.safeParse(params);
  if (!mapId.success) {
    return privateResponse('Invalid map ID', 400);
  }

  const accessRole = await getMapAccessRole(mapId.data.mapId, session.user.id);
  if (!accessRole) {
    return privateResponse('Map not found or access denied', 403);
  }

  return proxyElectricShape(
    request,
    getTokenInstanceShapeDefinition(mapId.data.mapId, session.user.id)
  );
};

export const Route = createFileRoute('/api/electric/token-instances/$mapId')({
  server: {
    handlers: {
      GET: handleTokenInstanceShape,
      POST: handleTokenInstanceShape,
    },
  },
});
