import { createTRPCClient, createWSClient, wsLink } from '@trpc/client';
import { initTRPC } from '@trpc/server';
import { expect, mock, spyOn, test } from 'bun:test';
import { EventEmitter, on } from 'node:events';
import superjson from 'superjson';

import { sessionStreamHandlers } from '@/components/pages/map/session/session-stream';
import { publishCollectionChange } from '@/server/collection-sync';
import { listPresence } from '@/server/presence';
import { RefetchChannel } from '@/utils/refetch-channels';

const emitter = new EventEmitter();
let gate = Promise.withResolvers<void>();
let entered = Promise.withResolvers<void>();
let procedureSignal: AbortSignal | undefined;
const wasAborted = () => !!procedureSignal?.aborted;
let active = 0;
let contextGate: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let sessionValid = true;
let accessGate: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let accessStarted: ReturnType<typeof Promise.withResolvers<void>> | undefined;
const trpc = initTRPC
  .context<{
    auth: { user: { id: string }; session: { id: string; expiresAt: Date } };
  }>()
  .create({ transformer: superjson });
const watch = trpc.procedure
  .use(async ({ next, signal }) => {
    procedureSignal = signal;
    entered.resolve();
    await gate.promise;
    return next();
  })
  .subscription(async function* ({ signal }) {
    active++;
    try {
      yield 'ready';
      for await (const [value] of on(emitter, 'change', { signal }))
        yield value;
    } finally {
      active--;
    }
  });
mock.module('nitro/h3', () => ({
  defineWebSocketHandler: (handler: unknown) => handler,
}));
mock.module('@/trpc/init', () => ({
  createWsContext: async () => {
    if (contextGate) await contextGate.promise;
    return {
      auth: sessionValid
        ? {
            user: { id: 'ws-user' },
            session: {
              id: 'ws-session',
              expiresAt: new Date(Date.now() + 60_000),
            },
          }
        : null,
    };
  },
  router: trpc.router,
  protectedProcedure: trpc.procedure,
}));
mock.module('@/db/access', () => ({
  getMapAccessRole: async () => {
    if (accessGate) {
      accessStarted?.resolve();
      await accessGate.promise;
    }
    return 'owner';
  },
  getTokenTemplateAccessRole: async () => 'owner',
  getTokenTemplateAccess: async () => ({ role: 'owner', version: 1 }),
}));
mock.module('@/server/collection-sync-listener', () => ({
  waitForCollectionSyncReady: async () => true,
}));
const { syncRouter } = await import('@/trpc/routers/sync');
const appRouter = trpc.router({ watch, sync: syncRouter });
mock.module('@/trpc/routers', () => ({ appRouter }));
mock.module('@/utils/server-env', () => ({
  serverEnv: { BETTER_AUTH_URL: 'https://app.example.test' },
}));
const handler = (await import('@/nitro/routes/api/trpc/ws'))
  .default as unknown as {
  open: (peer: unknown) => Promise<void>;
  message: (peer: unknown, event: unknown) => Promise<void>;
  close: (peer: unknown) => Promise<void>;
};

class LoopbackSocket extends EventTarget {
  static clientFrames: string[] = [];
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;
  readyState = LoopbackSocket.CONNECTING;
  binaryType = 'arraybuffer';
  private readonly peer = {
    context: {} as Record<string, unknown>,
    request: new Request('http://internal/api/trpc/ws', {
      headers: { origin: 'https://app.example.test' },
    }),
    send: (data: string) =>
      queueMicrotask(() =>
        this.dispatchEvent(new MessageEvent('message', { data }))
      ),
    close: () => this.close(),
  };

  constructor(_url: string | URL) {
    super();
    queueMicrotask(() => {
      void handler.open(this.peer).then(() => {
        this.readyState = LoopbackSocket.OPEN;
        this.dispatchEvent(new Event('open'));
      });
    });
  }

  send(data: string) {
    LoopbackSocket.clientFrames.push(data);
    void handler.message(this.peer, { text: () => data });
  }

  close() {
    if (this.readyState === LoopbackSocket.CLOSED) return;
    this.readyState = LoopbackSocket.CLOSED;
    void handler.close(this.peer);
    this.dispatchEvent(new Event('close'));
  }
}

function makePeer() {
  const messages: Array<{
    result?: { type?: string; data?: unknown };
    error?: unknown;
  }> = [];
  return {
    context: {} as Record<string, unknown>,
    request: new Request('http://internal/api/trpc/ws', {
      headers: { origin: 'https://app.example.test' },
    }),
    send: (message: string) => {
      if (message !== 'PING') messages.push(JSON.parse(message));
    },
    close: () => {},
    messages,
  };
}

const event = (value: unknown) => ({ text: () => JSON.stringify(value) });

async function waitUntil(condition: () => boolean) {
  const deadline = Date.now() + 2_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Timed out');
    await Bun.sleep(5);
  }
}

for (const cancellation of ['unsubscribe', 'disconnect'] as const) {
  test(`${cancellation} cancels a subscription while authorization is pending`, async () => {
    gate = Promise.withResolvers<void>();
    entered = Promise.withResolvers<void>();
    procedureSignal = undefined;
    const peer = makePeer();
    await handler.open(peer);
    try {
      await handler.message(
        peer,
        event({
          id: 1,
          method: 'subscription',
          params: { path: 'watch', input: superjson.serialize(undefined) },
        })
      );
      await Promise.race([
        entered.promise,
        Bun.sleep(250).then(() => {
          throw new Error(JSON.stringify(peer.messages));
        }),
      ]);
      if (cancellation === 'unsubscribe')
        await handler.message(
          peer,
          event({ id: 1, method: 'subscription.stop' })
        );
      else await handler.close(peer);
      gate.resolve();
      await Bun.sleep(20);
      expect(wasAborted()).toBe(true);
      expect(active).toBe(0);
      expect(
        peer.messages.some((message) => message.result?.type === 'started')
      ).toBe(false);
    } finally {
      gate.resolve();
      await handler.close(peer);
      await waitUntil(() => active === 0);
    }
  });
}

test('a connected subscription receives events and stops cleanly', async () => {
  gate = Promise.withResolvers<void>();
  gate.resolve();
  entered = Promise.withResolvers<void>();
  const peer = makePeer();
  await handler.open(peer);
  try {
    await handler.message(
      peer,
      event({
        id: 1,
        method: 'subscription',
        params: { path: 'watch', input: superjson.serialize(undefined) },
      })
    );
    await waitUntil(
      () =>
        active === 1 &&
        peer.messages.some((message) => message.result?.type === 'data')
    );
    emitter.emit('change', 'changed');
    await waitUntil(
      () =>
        peer.messages.filter((message) => message.result?.type === 'data')
          .length >= 2
    );
    await handler.message(peer, event({ id: 1, method: 'subscription.stop' }));
    await waitUntil(
      () =>
        active === 0 &&
        peer.messages.some((message) => message.result?.type === 'stopped')
    );
    expect(wasAborted()).toBe(true);
  } finally {
    await handler.close(peer);
    await waitUntil(() => active === 0);
  }
});

test('session revocation stops an active subscription and removes presence', async () => {
  const intervals = spyOn(globalThis, 'setInterval');
  const mapId = 'ws-revocation-map';
  const peer = makePeer();
  try {
    await handler.open(peer);
    await handler.message(
      peer,
      event({
        id: 2,
        method: 'subscription',
        params: {
          path: 'sync.listen',
          input: superjson.serialize({ mapId, clientId: crypto.randomUUID() }),
        },
      })
    );
    await waitUntil(() => listPresence(mapId).includes('ws-user'));
    const check = intervals.mock.calls.find((call) => call[1] === 15_000)?.[0];
    if (typeof check !== 'function') throw new Error('Missing session check');
    sessionValid = false;
    check();
    await waitUntil(() => !listPresence(mapId).includes('ws-user'));
    const count = peer.messages.length;
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'token-1');
    await Bun.sleep(20);
    expect(peer.messages).toHaveLength(count);
  } finally {
    sessionValid = true;
    await handler.close(peer);
    intervals.mockRestore();
  }
});

test('the WebSocket adapter delivers real sync events and cleans map presence', async () => {
  const mapId = 'ws-probe-map';
  const peer = makePeer();
  await handler.open(peer);
  try {
    await handler.message(
      peer,
      event({
        id: 2,
        method: 'subscription',
        params: {
          path: 'sync.listen',
          input: superjson.serialize({ mapId, clientId: crypto.randomUUID() }),
        },
      })
    );
    await waitUntil(() => listPresence(mapId).includes('ws-user'));
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'token-1');
    await waitUntil(() =>
      peer.messages.some(
        (message) =>
          message.result?.type === 'data' &&
          JSON.stringify(message.result.data).includes('token-1')
      )
    );
    await handler.message(peer, event({ id: 2, method: 'subscription.stop' }));
    await waitUntil(
      () =>
        listPresence(mapId).length === 0 &&
        peer.messages.some((message) => message.result?.type === 'stopped')
    );
    expect(
      peer.messages.some((message) => message.result?.type === 'stopped')
    ).toBe(true);
  } finally {
    await handler.close(peer);
    await waitUntil(() => listPresence(mapId).length === 0);
  }
});

test('the installed tRPC WebSocket client receives sync events through the adapter', async () => {
  const mapId = 'ws-client-probe-map';
  const events: Array<{ channel: string | null; key?: string }> = [];
  const ws = createWSClient({
    url: 'ws://app.example.test/api/trpc/ws',
    WebSocket: LoopbackSocket as unknown as typeof WebSocket,
    lazy: { enabled: true, closeMs: 50 },
  });
  const client = createTRPCClient<typeof appRouter>({
    links: [wsLink({ client: ws, transformer: superjson })],
  });
  const subscription = client.sync.listen.subscribe(
    { mapId, clientId: crypto.randomUUID() },
    { onData: (value) => events.push(value) }
  );
  try {
    await waitUntil(() => events.some((value) => value.channel === null));
    publishCollectionChange(RefetchChannel.mapNotes(mapId), 'note-1');
    await waitUntil(() => events.some((value) => value.key === 'note-1'));
    expect(listPresence(mapId)).toEqual(['ws-user']);
  } finally {
    subscription.unsubscribe();
    await waitUntil(() => listPresence(mapId).length === 0);
    await ws.close();
  }
});

test('a busy tRPC client responds to the server heartbeat', async () => {
  const intervals = spyOn(globalThis, 'setInterval');
  const mapId = 'ws-busy-client';
  const events: Array<{ channel: string | null; key?: string }> = [];
  LoopbackSocket.clientFrames = [];
  const ws = createWSClient({
    url: 'ws://app.example.test/api/trpc/ws',
    WebSocket: LoopbackSocket as unknown as typeof WebSocket,
    lazy: { enabled: true, closeMs: 50 },
    keepAlive: { enabled: true, intervalMs: 40, pongTimeoutMs: 100 },
  });
  const client = createTRPCClient<typeof appRouter>({
    links: [wsLink({ client: ws, transformer: superjson })],
  });
  const subscription = client.sync.listen.subscribe(
    { mapId, clientId: crypto.randomUUID() },
    { onData: (value) => events.push(value) }
  );
  let publisher: ReturnType<typeof setInterval> | undefined;
  try {
    await waitUntil(() => events.some((value) => value.channel === null));
    const check = intervals.mock.calls.find((call) => call[1] === 15_000)?.[0];
    if (typeof check !== 'function') throw new Error('Missing session check');
    publisher = setInterval(
      () => publishCollectionChange(RefetchChannel.mapNotes(mapId), 'note'),
      5
    );
    await Bun.sleep(100);
    expect(events.length).toBeGreaterThan(2);
    expect(LoopbackSocket.clientFrames).not.toContain('PING');
    check();
    await waitUntil(() => LoopbackSocket.clientFrames.includes('PONG'));
    expect(listPresence(mapId)).toEqual(['ws-user']);
  } finally {
    clearInterval(publisher);
    subscription.unsubscribe();
    await waitUntil(() => listPresence(mapId).length === 0);
    await ws.close();
    intervals.mockRestore();
  }
});

test('the session screen waits for a snapshot and disconnects when its stream stops', async () => {
  const mapId = 'ws-snapshot-readiness';
  accessGate = Promise.withResolvers<void>();
  accessStarted = Promise.withResolvers<void>();
  const ready = { current: false };
  const channels: Array<string | null> = [];
  let disconnects = 0;
  const handlers = sessionStreamHandlers(
    ready,
    (channel) => channels.push(channel),
    () => disconnects++
  );
  const states: string[] = [];
  const ws = createWSClient({
    url: 'ws://app.example.test/api/trpc/ws',
    WebSocket: LoopbackSocket as unknown as typeof WebSocket,
    lazy: { enabled: true, closeMs: 50 },
  });
  const client = createTRPCClient<typeof appRouter>({
    links: [wsLink({ client: ws, transformer: superjson })],
  });
  const subscription = client.sync.listen.subscribe(
    { mapId, clientId: crypto.randomUUID() },
    {
      ...handlers,
      onConnectionStateChange: (state) => {
        states.push(state.state);
        handlers.onConnectionStateChange(state);
      },
    }
  );
  try {
    await accessStarted.promise;
    await waitUntil(() => states.includes('pending'));
    expect(ready.current).toBe(false);
    expect(channels).toEqual([]);
    accessGate.resolve();
    await waitUntil(() => ready.current);
    expect(channels[0]).toBeNull();
    const previousDisconnects = disconnects;
    handlers.onStopped();
    expect(ready.current).toBe(false);
    expect(disconnects).toBe(previousDisconnects + 1);
  } finally {
    accessGate.resolve();
    accessGate = undefined;
    accessStarted = undefined;
    subscription.unsubscribe();
    await waitUntil(() => listPresence(mapId).length === 0);
    await ws.close();
  }
});

test('a cancelled map subscription cannot join presence after a delayed access check', async () => {
  const mapId = 'ws-delayed-access';
  accessGate = Promise.withResolvers<void>();
  accessStarted = Promise.withResolvers<void>();
  const peer = makePeer();
  await handler.open(peer);
  try {
    await handler.message(
      peer,
      event({
        id: 3,
        method: 'subscription',
        params: {
          path: 'sync.listen',
          input: superjson.serialize({ mapId, clientId: crypto.randomUUID() }),
        },
      })
    );
    await accessStarted.promise;
    await handler.message(peer, event({ id: 3, method: 'subscription.stop' }));
    accessGate.resolve();
    const data = peer.context.trpc as {
      abortControllers: Map<unknown, AbortController>;
    };
    await waitUntil(() => data.abortControllers.size === 0);
    expect(listPresence(mapId)).toEqual([]);
  } finally {
    accessGate.resolve();
    accessGate = undefined;
    accessStarted = undefined;
    await handler.close(peer);
  }
});

test('disconnect during WebSocket authentication does not start pending subscriptions', async () => {
  contextGate = Promise.withResolvers<void>();
  gate = Promise.withResolvers<void>();
  gate.resolve();
  entered = Promise.withResolvers<void>();
  const peer = makePeer();
  await handler.open(peer);
  const message = handler.message(
    peer,
    event({
      id: 1,
      method: 'subscription',
      params: { path: 'watch', input: superjson.serialize(undefined) },
    })
  );
  await handler.close(peer);
  contextGate.resolve();
  await message;
  await handler.message(peer, { text: () => 'PING' });
  await Bun.sleep(20);
  expect(active).toBe(0);
  expect(peer.messages).toEqual([]);
  contextGate = undefined;
});

test('a duplicate request ID does not replace a pending subscription', async () => {
  gate = Promise.withResolvers<void>();
  entered = Promise.withResolvers<void>();
  procedureSignal = undefined;
  const peer = makePeer();
  const start = {
    id: 1,
    method: 'subscription',
    params: { path: 'watch', input: superjson.serialize(undefined) },
  };
  await handler.open(peer);
  try {
    await handler.message(peer, event(start));
    await entered.promise;
    await handler.message(peer, event(start));
    expect(peer.messages.some((message) => !!message.error)).toBe(true);
    await handler.message(peer, event({ id: 1, method: 'subscription.stop' }));
    gate.resolve();
    await Bun.sleep(20);
    expect(wasAborted()).toBe(true);
    expect(active).toBe(0);
  } finally {
    gate.resolve();
    await handler.close(peer);
    await waitUntil(() => active === 0);
  }
});
