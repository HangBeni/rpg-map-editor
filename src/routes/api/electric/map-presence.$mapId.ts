import { createFileRoute } from '@tanstack/react-router';

import { auth } from '@/auth';
import { getMapAccessRole } from '@/db/access';
import { mapPresenceListSchema } from '@/db/schemas/map-presence/validation';
import { getMapPresenceShapeDefinition } from '@/electric/map-presence-shape';
import { proxyElectricShape } from '@/electric/proxy';

function privateResponse(body: string, status: number) {
  return new Response(body, {
    status,
    headers: {
      'cache-control': 'private, no-store',
      vary: 'Cookie',
    },
  });
}

const handleMapPresenceShape = async ({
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

  const mapId = mapPresenceListSchema.safeParse(params);
  if (!mapId.success) {
    return privateResponse('Invalid map ID', 400);
  }

  const accessRole = await getMapAccessRole(mapId.data.mapId, session.user.id);
  if (!accessRole) {
    return privateResponse('Map not found or access denied', 403);
  }

  return proxyElectricShape(
    request,
    getMapPresenceShapeDefinition(mapId.data.mapId)
  );
};

export const Route = createFileRoute('/api/electric/map-presence/$mapId')({
  server: {
    handlers: {
      GET: handleMapPresenceShape,
      POST: handleMapPresenceShape,
    },
  },
});
