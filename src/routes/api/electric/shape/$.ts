import { ELECTRIC_PROTOCOL_QUERY_PARAMS } from '@electric-sql/client';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

import { auth } from '@/auth';
import { hasMapAccess } from '@/db/access';
import { serverEnv } from '@/utils/server-env';

const tableAllowlist = new Set([
  'todo',
  'map_chunk',
  'map_fog_chunk',
  'token_instance',
]);

const tableSchema = z.enum([
  'todo',
  'map_chunk',
  'map_fog_chunk',
  'token_instance',
]);
const mapIdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/);

const getElectricShapeUrl = () => {
  const url = new URL(serverEnv.ELECTRIC_URL);
  if (!url.pathname.endsWith('/v1/shape')) {
    const normalizedPath = url.pathname.endsWith('/')
      ? `${url.pathname}v1/shape`
      : `${url.pathname}/v1/shape`;
    url.pathname = normalizedPath;
  }
  return url;
};

const isMapScopedTable = (table: z.infer<typeof tableSchema>) =>
  table !== 'todo';

const buildWhere = (
  table: z.infer<typeof tableSchema>,
  mapId: string | null
) => {
  if (!isMapScopedTable(table)) {
    return null;
  }

  if (!mapId) {
    return null;
  }

  if (table === 'token_instance') {
    return `"map_id" = '${mapId}'`;
  }

  return `"map_id" = '${mapId}'`;
};

const handler = async ({ request }: { request: Request }) => {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session) {
    return new Response('Unauthorized', { status: 401 });
  }

  const requestUrl = new URL(request.url);

  const parsedTable = tableSchema.safeParse(
    requestUrl.searchParams.get('table')
  );
  const rawMapId = requestUrl.searchParams.get('mapId');

  if (!parsedTable.success) {
    return new Response('Invalid Electric shape request', { status: 400 });
  }

  const table = parsedTable.data;

  if (!tableAllowlist.has(table)) {
    return new Response('Table is not allowed for Electric sync', {
      status: 403,
    });
  }

  if (isMapScopedTable(table)) {
    const parsedMapId = mapIdSchema.safeParse(rawMapId);
    if (!parsedMapId.success) {
      return new Response('Invalid Electric shape request', { status: 400 });
    }

    const canAccess = await hasMapAccess(parsedMapId.data, session.user.id);
    if (!canAccess) {
      return new Response('Forbidden', { status: 403 });
    }
  }

  const upstreamUrl = getElectricShapeUrl();
  const upstreamSearch = upstreamUrl.searchParams;

  for (const key of ELECTRIC_PROTOCOL_QUERY_PARAMS) {
    const value = requestUrl.searchParams.get(key);
    if (value !== null) {
      upstreamSearch.set(key, value);
    }
  }

  upstreamSearch.set('table', table);
  const whereClause = buildWhere(table, rawMapId);
  if (whereClause) {
    upstreamSearch.set('where', whereClause);
  }

  const response = await fetch(upstreamUrl, {
    method: 'GET',
    headers: {
      accept: request.headers.get('accept') ?? 'text/event-stream',
      'cache-control': request.headers.get('cache-control') ?? 'no-cache',
      'last-event-id': request.headers.get('last-event-id') ?? '',
    },
    signal: request.signal,
  });

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
};

export const Route = createFileRoute('/api/electric/shape/$')({
  server: {
    handlers: {
      GET: handler,
    },
  },
});
