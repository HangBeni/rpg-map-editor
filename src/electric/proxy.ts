import { ELECTRIC_PROTOCOL_QUERY_PARAMS } from '@electric-sql/client';

import { serverEnv } from '@/utils/server-env';

const electricProtocolQueryParams = new Set(ELECTRIC_PROTOCOL_QUERY_PARAMS);
const electricSubsetBodyParams = new Set([
  'where',
  'params',
  'limit',
  'offset',
  'order_by',
  'where_expr',
  'order_by_expr',
]);

export interface ElectricShapeDefinition {
  table: string;
  columns: readonly string[];
  queryableColumns: readonly string[];
  where: string;
  params: Readonly<Record<string, string>>;
}

function getElectricShapeUrl() {
  const url = new URL(serverEnv.ELECTRIC_URL);
  const pathname = url.pathname.replace(/\/$/, '');
  if (pathname.endsWith('/v1/shape')) {
    url.pathname = pathname;
  } else {
    url.pathname = `${pathname}/v1/shape`;
  }
  return url;
}

async function getElectricSubsetBody(request: Request) {
  const body = (await request.json()) as unknown;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('Electric subset body must be a JSON object');
  }

  return Object.fromEntries(
    Object.entries(body).filter(([key]) => electricSubsetBodyParams.has(key))
  );
}

function addCookieVary(headers: Headers) {
  const vary = headers.get('vary');
  const values = vary
    ? vary.split(',').map((value) => value.trim().toLowerCase())
    : [];

  if (!values.includes('cookie')) {
    headers.set('vary', vary ? `${vary}, Cookie` : 'Cookie');
  }
}

export async function proxyElectricShape(
  request: Request,
  shape: ElectricShapeDefinition
) {
  const requestUrl = new URL(request.url);
  const upstreamUrl = getElectricShapeUrl();

  for (const [key, value] of requestUrl.searchParams) {
    if (electricProtocolQueryParams.has(key)) {
      upstreamUrl.searchParams.set(key, value);
    }
  }

  upstreamUrl.searchParams.set('table', shape.table);
  upstreamUrl.searchParams.set('columns', shape.columns.join(','));
  upstreamUrl.searchParams.set(
    'queryable_columns',
    shape.queryableColumns.join(',')
  );
  upstreamUrl.searchParams.set('where', shape.where);
  for (const [key, value] of Object.entries(shape.params)) {
    upstreamUrl.searchParams.set(`params[${key}]`, value);
  }
  upstreamUrl.searchParams.set('secret', serverEnv.ELECTRIC_SECRET);

  let body: string | undefined;
  if (request.method === 'POST') {
    try {
      body = JSON.stringify(await getElectricSubsetBody(request));
    } catch {
      return new Response('Invalid Electric subset request', {
        status: 400,
        headers: {
          'cache-control': 'private, no-store',
          vary: 'Cookie',
        },
      });
    }
  }

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch(upstreamUrl, {
      method: request.method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body,
      signal: request.signal,
    });
  } catch (error) {
    if (request.signal.aborted) throw error;

    return new Response('Electric sync service is unavailable', {
      status: 502,
      headers: {
        'cache-control': 'private, no-store',
        vary: 'Cookie',
      },
    });
  }

  const headers = new Headers(upstreamResponse.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.set('cache-control', 'private, no-store');
  addCookieVary(headers);

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers,
  });
}
