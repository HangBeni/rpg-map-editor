import { initTRPC, TRPCError } from '@trpc/server';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { expect, mock, test } from 'bun:test';
import superjson from 'superjson';

import { publishCollectionChange } from '@/server/collection-sync';
import {
  audioReadiness,
  getTemplateLock,
  listPresence,
  listTemplatePresence,
  setAudioReady,
  setTemplateEditingState,
} from '@/server/presence';
import { RefetchChannel } from '@/utils/refetch-channels';

type Context = { auth: { user: { id: string }; session: { expiresAt: Date } } };
const trpc = initTRPC.context<Context>().create({
  transformer: superjson,
  sse: { ping: { enabled: true, intervalMs: 25 }, maxDurationMs: 500 },
});
const protectedProcedure = trpc.procedure.use(({ ctx, next }) => {
  if (ctx.auth.session.expiresAt <= new Date())
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  return next({ ctx });
});
mock.module('@/trpc/init', () => ({ router: trpc.router, protectedProcedure }));
mock.module('@/db/access', () => ({
  getMapAccessRole: async () => 'owner',
  getTokenTemplateAccessRole: async () => 'owner',
  getTokenTemplateAccess: async () => ({ role: 'owner', version: 1 }),
}));
mock.module('@/server/collection-sync-listener', () => ({
  waitForCollectionSyncReady: async () => true,
}));
const { syncRouter } = await import('@/trpc/routers/sync');
const router = trpc.router({ sync: syncRouter });

async function openStream(
  mapId: string | undefined,
  clientId: string,
  expiresAt: Date,
  templateId?: string
) {
  const abort = new AbortController();
  const input = encodeURIComponent(
    JSON.stringify(superjson.serialize({ mapId, clientId, templateId }))
  );
  const request = new Request(
    `http://localhost/api/trpc/sync.listen?input=${input}`,
    { signal: abort.signal }
  );
  const response = await fetchRequestHandler({
    endpoint: '/api/trpc',
    req: request,
    router,
    createContext: () => ({
      auth: { user: { id: 'probe-user' }, session: { expiresAt } },
    }),
  });
  if (!response.body) throw new Error('Missing SSE response body');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return {
    response,
    async next() {
      while (!buffer.includes('\n\n')) {
        const chunk = await reader.read();
        if (chunk.done) return undefined;
        buffer += decoder.decode(chunk.value, { stream: true });
      }
      const end = buffer.indexOf('\n\n');
      const frame = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      const event = frame.match(/^event: (.*)$/m)?.[1];
      const data = frame.match(/^data: (.*)$/m)?.[1];
      if (!data || event) return { event };
      return {
        event,
        value: superjson.deserialize<{ channel: string | null; key?: string }>(
          JSON.parse(data)
        ),
      };
    },
    async close() {
      abort.abort();
      await reader.cancel().catch(() => {});
    },
  };
}

async function waitUntil(condition: () => boolean) {
  const deadline = Date.now() + 2_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Timed out');
    await Bun.sleep(5);
  }
}

test('the real sync subscription streams keyed events and cleans presence on cancellation', async () => {
  const mapId = 'sse-probe-delivery';
  const stream = await openStream(
    mapId,
    crypto.randomUUID(),
    new Date(Date.now() + 5_000)
  );
  try {
    expect(stream.response.headers.get('content-type')).toBe(
      'text/event-stream'
    );
    let frame = await stream.next();
    while (frame && frame.value?.channel !== null) frame = await stream.next();
    expect(frame?.value?.channel).toBeNull();
    expect(listPresence(mapId)).toEqual(['probe-user']);
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'token-1');
    do {
      frame = await stream.next();
    } while (frame && frame.value?.channel !== RefetchChannel.mapTokens(mapId));
    expect(frame?.value?.key).toBe('token-1');
  } finally {
    await stream.close();
    await waitUntil(() => listPresence(mapId).length === 0);
  }
});

test('a forced SSE reconnect clears per-tab audio readiness', async () => {
  const mapId = 'sse-probe-readiness';
  const clientId = crypto.randomUUID();
  const first = await openStream(mapId, clientId, new Date(Date.now() + 5_000));
  try {
    let frame = await first.next();
    while (frame && frame.value?.channel !== null) frame = await first.next();
    expect(setAudioReady(mapId, 'probe-user', clientId, 7)).toBe(true);
    expect(audioReadiness(mapId, 7, ['probe-user'])).toEqual({
      total: 1,
      ready: 1,
    });
    const endEvents: string[] = [];
    let next = await first.next();
    while (next) {
      if (next.event) endEvents.push(next.event);
      next = await first.next();
    }
    expect(endEvents).not.toContain('return');
    await waitUntil(() => listPresence(mapId).length === 0);
  } finally {
    await first.close();
  }
  const second = await openStream(
    mapId,
    clientId,
    new Date(Date.now() + 5_000)
  );
  try {
    let frame = await second.next();
    while (frame && frame.value?.channel !== null) frame = await second.next();
    expect(frame?.value?.channel).toBeNull();
    expect(audioReadiness(mapId, 7, ['probe-user'])).toEqual({
      total: 1,
      ready: 0,
    });
  } finally {
    await second.close();
    await waitUntil(() => listPresence(mapId).length === 0);
  }
});

test('server pings alone do not remove a client that stops consuming events', async () => {
  const mapId = 'sse-probe-stalled';
  const stream = await openStream(
    mapId,
    crypto.randomUUID(),
    new Date(Date.now() + 5_000)
  );
  try {
    let frame = await stream.next();
    while (frame && frame.value?.channel !== null) frame = await stream.next();
    await Bun.sleep(125);
    expect(listPresence(mapId)).toEqual(['probe-user']);
  } finally {
    await stream.close();
    await waitUntil(() => listPresence(mapId).length === 0);
  }
});

test('a forced SSE reconnect releases the template lock until editing is reported again', async () => {
  const templateId = 'sse-probe-template';
  const clientId = crypto.randomUUID();
  const first = await openStream(
    undefined,
    clientId,
    new Date(Date.now() + 5_000),
    templateId
  );
  try {
    let frame = await first.next();
    while (frame && frame.value?.channel !== null) frame = await first.next();
    setTemplateEditingState(templateId, 'probe-user', clientId, true, ['name']);
    expect(getTemplateLock(templateId, 'other-user')).toBe('probe-user');
    while (await first.next()) {}
    await waitUntil(() => !getTemplateLock(templateId, 'other-user'));
  } finally {
    await first.close();
  }
  const second = await openStream(
    undefined,
    clientId,
    new Date(Date.now() + 5_000),
    templateId
  );
  try {
    let frame = await second.next();
    while (frame && frame.value?.channel !== null) frame = await second.next();
    expect(frame?.value?.channel).toBeNull();
    expect(listTemplatePresence(templateId)[0]?.editing).toBe(false);
    expect(getTemplateLock(templateId, 'other-user')).toBeUndefined();
  } finally {
    await second.close();
    await waitUntil(() => listTemplatePresence(templateId).length === 0);
  }
});

test('checking session expiry only at subscription start does not close an SSE stream', async () => {
  const mapId = 'sse-probe-expiry';
  const expiresAt = new Date(Date.now() + 5_000);
  const stream = await openStream(mapId, crypto.randomUUID(), expiresAt);
  try {
    let frame = await stream.next();
    while (frame && frame.value?.channel !== null) frame = await stream.next();
    expiresAt.setTime(Date.now() - 1);
    publishCollectionChange(RefetchChannel.mapNotes(mapId), 'after-expiry');
    do {
      frame = await stream.next();
    } while (frame && frame.value?.key !== 'after-expiry');
    expect(frame?.value?.key).toBe('after-expiry');
  } finally {
    await stream.close();
    await waitUntil(() => listPresence(mapId).length === 0);
  }
});
