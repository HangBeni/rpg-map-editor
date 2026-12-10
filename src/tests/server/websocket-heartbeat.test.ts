import { initTRPC } from '@trpc/server';
import { expect, mock, spyOn, test } from 'bun:test';

const trpc = initTRPC.create();
let expiresAt = Date.now() + 60_000;
let sessionId: string | undefined = 'session-1';
let failure: Error | undefined;
let gate: ReturnType<typeof Promise.withResolvers<void>> | undefined;
let sessionChecks = 0;
mock.module('nitro/h3', () => ({
  defineWebSocketHandler: (handler: unknown) => handler,
}));
mock.module('@/trpc/init', () => ({
  createWsContext: async () => {
    sessionChecks++;
    if (gate) await gate.promise;
    if (failure) throw failure;
    return {
      auth: sessionId
        ? {
            user: { id: 'user-1' },
            session: { id: sessionId, expiresAt: new Date(expiresAt) },
          }
        : null,
    };
  },
  router: trpc.router,
  protectedProcedure: trpc.procedure,
}));
mock.module('@/trpc/routers', () => ({ appRouter: trpc.router({}) }));
mock.module('@/utils/server-env', () => ({
  serverEnv: { BETTER_AUTH_URL: 'https://app.example.test' },
}));

const handler = (await import('@/nitro/routes/api/trpc/ws'))
  .default as unknown as {
  message: (peer: unknown, event: unknown) => Promise<void>;
  open: (peer: unknown) => Promise<void>;
  close: (peer: unknown) => Promise<void>;
};

test('WebSocket starts the inactivity timer before the first message', async () => {
  const timers = spyOn(globalThis, 'setTimeout');
  const closed: Array<{ code: number; reason: string }> = [];
  const peer = {
    context: {} as Record<string, unknown>,
    request: new Request('http://app.internal/api/trpc/ws', {
      headers: { origin: 'https://app.example.test' },
    }),
    send: () => {},
    close: (code: number, reason: string) => closed.push({ code, reason }),
  };
  try {
    await handler.open(peer);
    const heartbeat = timers.mock.calls.find((call) => call[1] === 45_000)?.[0];
    expect(heartbeat).toBeDefined();
    if (typeof heartbeat !== 'function')
      throw new Error('Missing heartbeat timer');
    heartbeat();
    expect(closed).toEqual([{ code: 1001, reason: 'Heartbeat timed out' }]);
  } finally {
    await handler.close(peer);
    timers.mockRestore();
  }
});

test('WebSocket rejects expired or invalid sessions at setup', async () => {
  for (const time of [Date.now() - 1_000, Number.NaN]) {
    expiresAt = time;
    const sent: string[] = [];
    const closed: number[] = [];
    const peer = {
      context: {} as Record<string, unknown>,
      request: new Request('http://app.internal/api/trpc/ws', {
        headers: { origin: 'https://app.example.test' },
      }),
      send: (message: string) => sent.push(message),
      close: () => closed.push(1),
    };
    try {
      await handler.open(peer);
      const data = peer.context.trpc as { ctx: Promise<unknown> };
      await data.ctx;
      await Promise.resolve();
      expect(closed).toHaveLength(1);
      expect(JSON.parse(sent[0]!).error.data.code).toBe('UNAUTHORIZED');
    } finally {
      await handler.close(peer);
    }
  }
  expiresAt = Date.now() + 60_000;
});

test('WebSocket closes when the authenticated session expires', async () => {
  expiresAt = Date.now() + 60_000;
  const timers = spyOn(globalThis, 'setTimeout');
  const closed: Array<{ code: number; reason: string }> = [];
  const peer = {
    context: {} as Record<string, unknown>,
    request: new Request('http://app.internal/api/trpc/ws', {
      headers: { origin: 'https://app.example.test' },
    }),
    send: () => {},
    close: (code: number, reason: string) => closed.push({ code, reason }),
  };
  try {
    await handler.open(peer);
    const data = peer.context.trpc as { ctx: Promise<unknown> };
    await data.ctx;
    const expiry = timers.mock.calls.find(
      (call) =>
        typeof call[1] === 'number' && call[1] > 50_000 && call[1] <= 60_000
    )?.[0];
    if (typeof expiry !== 'function')
      throw new Error('Missing session expiry timer');
    expiry();
    expect(closed).toEqual([{ code: 1008, reason: 'Session expired' }]);
  } finally {
    await handler.close(peer);
    timers.mockRestore();
  }
});

test('WebSocket pings reset the inactivity timer', async () => {
  const clear = spyOn(globalThis, 'clearTimeout');
  const sent: string[] = [];
  const peer = {
    context: {} as Record<string, unknown>,
    request: new Request('http://app.internal/api/trpc/ws', {
      headers: { origin: 'https://app.example.test' },
    }),
    send: (message: string) => sent.push(message),
    close: () => {},
  };
  const ping = { text: () => 'PING' };
  try {
    await handler.open(peer);
    await handler.message(peer, ping);
    const data = peer.context.trpc as {
      inactivity?: ReturnType<typeof setTimeout>;
    };
    const firstTimer = data.inactivity;
    expect(firstTimer).toBeDefined();
    await handler.message(peer, ping);
    expect(data.inactivity).toBeDefined();
    expect(data.inactivity).not.toBe(firstTimer);
    expect(clear).toHaveBeenCalledWith(firstTimer);
    expect(sent).toEqual(['PONG', 'PONG']);
  } finally {
    await handler.close(peer);
    clear.mockRestore();
  }
});

test('WebSocket closes and aborts pending work when a session is revoked or changed', async () => {
  for (const nextSession of [undefined, 'another-session']) {
    sessionId = 'session-1';
    const intervals = spyOn(globalThis, 'setInterval');
    const sent: string[] = [];
    const closed: Array<{ code: number; reason: string }> = [];
    const peer = {
      context: {} as Record<string, unknown>,
      request: new Request('http://app.internal/api/trpc/ws', {
        headers: { origin: 'https://app.example.test' },
      }),
      send: (message: string) => sent.push(message),
      close: (code: number, reason: string) => closed.push({ code, reason }),
    };
    try {
      await handler.open(peer);
      const data = peer.context.trpc as {
        ctx: Promise<unknown>;
        abortControllers: Map<number, AbortController>;
      };
      await data.ctx;
      const controller = new AbortController();
      data.abortControllers.set(1, controller);
      sessionId = nextSession;
      const check = intervals.mock.calls.find(
        (call) => call[1] === 15_000
      )?.[0];
      if (typeof check !== 'function') throw new Error('Missing session check');
      check();
      await Bun.sleep(0);
      expect(closed).toEqual([{ code: 1008, reason: 'Session invalid' }]);
      expect(controller.signal.aborted).toBe(true);
      expect(sent).toEqual([]);
    } finally {
      await handler.close(peer);
      sessionId = 'session-1';
      intervals.mockRestore();
    }
  }
});

test('WebSocket closes on authentication failure and ignores a late result after disconnect', async () => {
  const intervals = spyOn(globalThis, 'setInterval');
  const sent: string[] = [];
  const closed: number[] = [];
  const peer = {
    context: {} as Record<string, unknown>,
    request: new Request('http://app.internal/api/trpc/ws', {
      headers: { origin: 'https://app.example.test' },
    }),
    send: (message: string) => sent.push(message),
    close: (code: number) => closed.push(code),
  };
  const errors = spyOn(console, 'error').mockImplementation(() => {});
  try {
    await handler.open(peer);
    const data = peer.context.trpc as { ctx: Promise<unknown> };
    await data.ctx;
    failure = new Error('database unavailable');
    const check = intervals.mock.calls.find((call) => call[1] === 15_000)?.[0];
    if (typeof check !== 'function') throw new Error('Missing session check');
    check();
    await Bun.sleep(0);
    expect(closed).toEqual([1011]);
    expect(sent).toEqual([]);
    expect(errors).toHaveBeenCalled();
  } finally {
    failure = undefined;
    await handler.close(peer);
    errors.mockRestore();
  }

  const second = { ...peer, context: {} as Record<string, unknown> };
  try {
    await handler.open(second);
    const data = second.context.trpc as { ctx: Promise<unknown> };
    await data.ctx;
    gate = Promise.withResolvers<void>();
    const before = sessionChecks;
    const check = intervals.mock.calls.at(-1)?.[0];
    if (typeof check !== 'function') throw new Error('Missing session check');
    check();
    await Promise.resolve();
    expect(sessionChecks - before).toBe(1);
    check();
    expect(closed).toEqual([1011, 1011]);
    gate.resolve();
    await Bun.sleep(0);
    expect(sent).toEqual([]);
    expect(closed).toEqual([1011, 1011]);
  } finally {
    gate?.resolve();
    gate = undefined;
    await handler.close(second);
    intervals.mockRestore();
  }
});

test('WebSocket accepts only the configured browser origin', async () => {
  const makePeer = (origin?: string) => {
    const closed: number[] = [];
    return {
      context: {} as Record<string, unknown>,
      request: new Request('http://app.internal/api/trpc/ws', {
        headers: origin ? { origin } : {},
      }),
      close: (code: number) => closed.push(code),
      send: () => {},
      closed,
    };
  };
  const valid = makePeer('https://app.example.test');
  const different = makePeer('https://other.example.test');
  const missing = makePeer();
  try {
    await handler.open(valid);
    await handler.open(different);
    await handler.open(missing);
    expect(valid.closed).toEqual([]);
    expect(different.closed).toEqual([1008]);
    expect(missing.closed).toEqual([1008]);
  } finally {
    await handler.close(valid);
    await handler.close(different);
    await handler.close(missing);
  }
});
