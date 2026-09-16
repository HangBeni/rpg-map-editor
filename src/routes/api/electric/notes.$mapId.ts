import { createFileRoute } from '@tanstack/react-router';

import { auth } from '@/auth';
import { getMapAccessRole } from '@/db/access';
import { noteListSchema } from '@/db/schemas/note/validation';
import { proxyElectricShape } from '@/electric/proxy';
import { getNoteShapeDefinition } from '@/electric/note-shape';

function privateResponse(body: string, status: number) {
  return new Response(body, {
    status,
    headers: {
      'cache-control': 'private, no-store',
      vary: 'Cookie',
    },
  });
}

const handleNoteShape = async ({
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

  const mapId = noteListSchema.safeParse(params);
  if (!mapId.success) {
    return privateResponse('Invalid map ID', 400);
  }

  const accessRole = await getMapAccessRole(mapId.data.mapId, session.user.id);
  if (!accessRole) {
    return privateResponse('Map not found or access denied', 403);
  }

  return proxyElectricShape(
    request,
    getNoteShapeDefinition(mapId.data.mapId, accessRole, session.user.id)
  );
};

export const Route = createFileRoute('/api/electric/notes/$mapId')({
  server: {
    handlers: {
      GET: handleNoteShape,
      POST: handleNoteShape,
    },
  },
});
