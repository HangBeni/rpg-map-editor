import {
  callTRPCProcedure,
  getErrorShape,
  getTRPCErrorFromUnknown,
  TRPCError,
  transformTRPCResponse,
} from '@trpc/server';
import { parseTRPCMessage, type TRPCResponseMessage } from '@trpc/server/rpc';
import { defineWebSocketHandler } from 'nitro/h3';

import { createWsContext } from '@/trpc/init';
import { appRouter } from '@/trpc/routers';
import { serverEnv } from '@/utils/server-env';

type PeerState = {
  closed: boolean;
  inactivity?: ReturnType<typeof setTimeout>;
  subscriptions: Map<string | number, AbortController>;
};

const getState = (peer: { context: Record<string, unknown> }) => {
  peer.context.trpc ??= {
    closed: false,
    subscriptions: new Map(),
  } satisfies PeerState;
  return peer.context.trpc as PeerState;
};

const send = (
  peer: { send: (message: string) => unknown },
  message: TRPCResponseMessage
) =>
  peer.send(
    JSON.stringify(transformTRPCResponse(appRouter._def._config, message))
  );

export default defineWebSocketHandler({
  upgrade(request) {
    const origin = request.headers.get('origin');
    if (!origin || !serverEnv.ALLOWED_ORIGINS.includes(origin)) {
      console.warn(`WebSocket rejected origin: ${origin}`);
      return new Response('Forbidden', { status: 403 });
    }
  },

  message(peer, event) {
    const state = getState(peer);
    if (state.closed) return;
    clearTimeout(state.inactivity);
    // The client sends PING every 15s; expire silent peers even without a close frame.
    state.inactivity = setTimeout(() => {
      state.closed = true;
      state.subscriptions.forEach((controller) => controller.abort());
      state.subscriptions.clear();
      peer.close(1001, 'Heartbeat timed out');
    }, 45_000);
    state.inactivity.unref?.();
    const text = event.text();
    if (text === 'PING') {
      peer.send('PONG');
      return;
    }

    let messages: ReturnType<typeof parseTRPCMessage>[];
    try {
      const raw: unknown = JSON.parse(text);
      messages = (Array.isArray(raw) ? raw : [raw]).map((message) =>
        parseTRPCMessage(message, appRouter._def._config.transformer)
      );
    } catch (cause) {
      send(peer, {
        id: null,
        error: getErrorShape({
          config: appRouter._def._config,
          error: new TRPCError({ code: 'PARSE_ERROR', cause }),
          type: 'unknown',
          path: undefined,
          input: undefined,
          ctx: undefined,
        }),
      });
      return;
    }

    messages.forEach((message, batchIndex) => {
      const { id, jsonrpc, method } = message;
      if (id === null) {
        peer.close(1008, 'Missing operation ID');
        return;
      }
      if (method === 'subscription.stop') {
        state.subscriptions.get(id)?.abort();
        return;
      }
      if (state.subscriptions.has(id)) {
        peer.close(1008, 'Invalid or duplicate operation ID');
        return;
      }

      const controller = new AbortController();
      state.subscriptions.set(id, controller);
      const { path, input } = message.params;
      let ctx: Awaited<ReturnType<typeof createWsContext>> | undefined;
      let expiry: ReturnType<typeof setTimeout> | undefined;

      void (async () => {
        try {
          if (method !== 'subscription') {
            throw new TRPCError({ code: 'METHOD_NOT_SUPPORTED' });
          }
          ctx = await createWsContext(peer.request);
          if (controller.signal.aborted || state.closed) return;
          if (!ctx.auth || ctx.auth.session.expiresAt.getTime() <= Date.now()) {
            throw new TRPCError({ code: 'UNAUTHORIZED' });
          }
          expiry = setTimeout(
            () => peer.close(1008, 'Session expired'),
            Math.min(
              ctx.auth.session.expiresAt.getTime() - Date.now(),
              2_147_483_647
            )
          );
          const result = await callTRPCProcedure({
            router: appRouter,
            path,
            getRawInput: async () => input,
            ctx,
            type: method,
            signal: controller.signal,
            batchIndex,
          });
          if (
            !result ||
            typeof (result as AsyncIterable<unknown>)[Symbol.asyncIterator] !==
              'function'
          ) {
            throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
          }
          const iterator = (result as AsyncIterable<unknown>)[
            Symbol.asyncIterator
          ]();
          const aborted = new Promise<null>((resolve) => {
            if (controller.signal.aborted) resolve(null);
            else
              controller.signal.addEventListener('abort', () => resolve(null), {
                once: true,
              });
          });
          try {
            if (controller.signal.aborted || state.closed) return;
            send(peer, { id, jsonrpc, result: { type: 'started' } });
            while (!controller.signal.aborted && !state.closed) {
              const next = await Promise.race([iterator.next(), aborted]);
              if (
                !next ||
                next.done ||
                controller.signal.aborted ||
                state.closed
              )
                break;
              send(peer, {
                id,
                jsonrpc,
                result: { type: 'data', data: next.value },
              });
            }
          } finally {
            await iterator.return?.();
          }
          if (!state.closed)
            send(peer, { id, jsonrpc, result: { type: 'stopped' } });
        } catch (cause) {
          if (!controller.signal.aborted && !state.closed) {
            send(peer, {
              id,
              jsonrpc,
              error: getErrorShape({
                config: appRouter._def._config,
                error: getTRPCErrorFromUnknown(cause),
                type: method,
                path,
                input,
                ctx,
              }),
            });
          }
        } finally {
          clearTimeout(expiry);
          controller.abort();
          state.subscriptions.delete(id);
        }
      })();
    });
  },

  close(peer) {
    const state = getState(peer);
    state.closed = true;
    clearTimeout(state.inactivity);
    state.subscriptions.forEach((controller) => controller.abort());
    state.subscriptions.clear();
  },
});
