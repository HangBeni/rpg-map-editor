/**
 * tRPC WebSocket transport for TanStack Start / Nitro.
 *
 * This is a port of the official `@trpc/server` WebSocket adapter
 * (`applyWSSHandler` / `getWSConnectionHandler`, source: `packages/server/src/adapters/ws.ts`
 * in trpc/trpc) onto a crossws peer. The official adapter is built for the `ws`
 * npm package's `WebSocketServer` (Node), which Nitro does not use — Nitro
 * serves WebSockets through crossws (`features.websocket`).
 *
 * KEEP IN SYNC: When you upgrade `@trpc/server`, diff the official adapter
 * against this one and port any protocol changes.
 *
 * On top of the official adapter this adds:
 * - an inactivity timeout (the client's wsLink keepAlive PINGs every 15s;
 *   silent peers are closed after 45s), and
 *   a session-expiry timer that closes the socket when the auth session dies.
 */

import {
  callTRPCProcedure,
  getErrorShape,
  getTRPCErrorFromUnknown,
  isTrackedEnvelope,
  TRPCError,
  transformTRPCResponse,
  type AnyRouter,
} from '@trpc/server';
import {
  isObservable,
  observableToAsyncIterable,
} from '@trpc/server/observable';
import {
  parseTRPCMessage,
  type TRPCClientOutgoingMessage,
  type TRPCResponseMessage,
} from '@trpc/server/rpc';
import { defineWebSocketHandler } from 'nitro/h3';

import { createWsContext } from '@/trpc/init';
import { appRouter } from '@/trpc/routers';

// The transport is router-agnostic at runtime, so we drop the specific router
// type here (the client still uses the full `AppRouter` for type safety).
const router = appRouter as AnyRouter;

type Context = Awaited<ReturnType<typeof createWsContext>>;

// Result of building the context: either the context, or the error that
// prevented it (mirrors the official adapter's createCtxPromise).
type CtxResult = { ok: true; value: Context } | { ok: false; error: TRPCError };

// Per-connection state, stored on the crossws peer's `context`.
type PeerData = {
  ctx: Promise<CtxResult> | undefined;
  abortControllers: Map<string | number, AbortController>;
  inactivity?: ReturnType<typeof setTimeout>;
  sessionExpiry?: ReturnType<typeof setTimeout>;
};

const getPeerData = (peer: { context: Record<string, unknown> }) => {
  if (!peer.context.trpc) {
    peer.context.trpc = { ctx: undefined, abortControllers: new Map() };
  }
  return peer.context.trpc as PeerData;
};

const send = (
  peer: { send: (msg: string) => void },
  msg: TRPCResponseMessage
) => peer.send(JSON.stringify(transformTRPCResponse(router._def._config, msg)));

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Matches @trpc/server's isAsyncIterable (kept inline to avoid importing from
// the "unstable-core-do-not-import" module).
const isAsyncIterable = (v: unknown): v is AsyncIterable<unknown> =>
  typeof (v as { [Symbol.asyncIterator]?: unknown } | null)?.[
    Symbol.asyncIterator
  ] === 'function';

export default defineWebSocketHandler({
  async open(peer) {
    // Mirror the official adapter's createCtxPromise: if building the context
    // fails (e.g. a DB error, or no valid session), send an error and close
    // the socket so the client reconnects (wsLink retries with backoff)
    // instead of sitting on a dead connection.
    getPeerData(peer).ctx = (async () => {
      try {
        const value = await createWsContext(peer.request);
        if (!value.auth) {
          throw new TRPCError({ code: 'UNAUTHORIZED' });
        }
        // Close the socket when the session expires mid-connection.
        const ms = value.auth.session.expiresAt.getTime() - Date.now();
        if (ms > 0) {
          const data = getPeerData(peer);
          data.sessionExpiry = setTimeout(
            () => peer.close(1008, 'Session expired'),
            Math.min(ms, 2_147_483_647)
          );
          data.sessionExpiry.unref?.();
        }
        return { ok: true as const, value };
      } catch (cause) {
        const error = getTRPCErrorFromUnknown(cause);
        send(peer, {
          id: null,
          jsonrpc: '2.0',
          error: getErrorShape({
            config: router._def._config,
            error,
            type: 'unknown',
            path: undefined,
            input: undefined,
            ctx: undefined,
          }),
        });
        queueMicrotask(() => peer.close());
        return { ok: false as const, error };
      }
    })();
  },

  async message(peer, event) {
    const text = event.text();
    // Protocol-level keep-alive.
    if (text === 'PING') {
      peer.send('PONG');
      return;
    }
    // The client PINGs every 15s; expire silent peers even without a close frame.
    const data = getPeerData(peer);
    clearTimeout(data.inactivity);
    data.inactivity = setTimeout(
      () => peer.close(1001, 'Heartbeat timed out'),
      45_000
    );
    data.inactivity.unref?.();

    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return;
    }

    const ctxResult = await data.ctx;
    if (!ctxResult?.ok) {
      // The context failed to build; the error was already sent and the socket
      // is closing (see open). Nothing more to do with this message.
      return;
    }
    const ctx = ctxResult.value;

    let msgs: TRPCClientOutgoingMessage[];
    try {
      msgs = (Array.isArray(raw) ? raw : [raw]).map((r) =>
        parseTRPCMessage(r, router._def._config.transformer)
      ) as TRPCClientOutgoingMessage[];
    } catch (cause) {
      send(peer, {
        id: null,
        jsonrpc: '2.0',
        error: getErrorShape({
          config: router._def._config,
          error: new TRPCError({ code: 'PARSE_ERROR', cause }),
          type: 'unknown',
          path: undefined,
          input: undefined,
          ctx,
        }),
      });
      return;
    }

    msgs.forEach((msg, batchIndex) => {
      const { id, jsonrpc, method } = msg;

      if (id === null) {
        const error = getTRPCErrorFromUnknown(
          new TRPCError({ code: 'PARSE_ERROR', message: '`id` is required' })
        );
        send(peer, {
          id: null,
          jsonrpc,
          error: getErrorShape({
            config: router._def._config,
            error,
            type: 'unknown',
            path: undefined,
            input: undefined,
            ctx,
          }),
        });
        return;
      }

      if (method === 'subscription.stop') {
        // Abort; the subscription's finally block removes the map entry.
        data.abortControllers.get(id)?.abort();
        return;
      }

      let { input } = msg.params;
      const { path, lastEventId } = msg.params;
      if (lastEventId !== undefined) {
        if (isPlainObject(input)) input = { ...input, lastEventId };
        else input ??= { lastEventId };
      }

      void (async () => {
        const abortController = new AbortController();

        const result = await callTRPCProcedure({
          router,
          path,
          getRawInput: async () => input,
          ctx,
          type: method,
          signal: abortController.signal,
          batchIndex,
        });

        const isIterableResult =
          isAsyncIterable(result) || isObservable(result);

        if (method !== 'subscription') {
          if (isIterableResult) {
            throw new TRPCError({
              code: 'UNSUPPORTED_MEDIA_TYPE',
              message: `Cannot return an async iterable or observable from a ${method} procedure with WebSockets`,
            });
          }
          send(peer, { id, jsonrpc, result: { type: 'data', data: result } });
          return;
        }

        if (!isIterableResult) {
          throw new TRPCError({
            message: `Subscription ${path} did not return an observable or an AsyncGenerator`,
            code: 'INTERNAL_SERVER_ERROR',
          });
        }

        if (data.abortControllers.has(id)) {
          throw new TRPCError({
            message: `Duplicate id ${id}`,
            code: 'BAD_REQUEST',
          });
        }

        data.abortControllers.set(id, abortController);

        const iterable = isObservable(result)
          ? observableToAsyncIterable(result, abortController.signal)
          : (result as AsyncIterable<unknown>);
        const iterator = iterable[Symbol.asyncIterator]();
        const abortPromise = new Promise<'abort'>((resolve) => {
          if (abortController.signal.aborted) return resolve('abort');
          abortController.signal.addEventListener('abort', () =>
            resolve('abort')
          );
        });

        send(peer, { id, jsonrpc, result: { type: 'started' } });

        try {
          for (;;) {
            const next = await Promise.race([
              iterator.next().catch(getTRPCErrorFromUnknown),
              abortPromise,
            ]);
            if (next === 'abort') break;
            if (next instanceof Error) {
              send(peer, {
                id,
                jsonrpc,
                error: getErrorShape({
                  config: router._def._config,
                  error: next,
                  type: method,
                  path,
                  input,
                  ctx,
                }),
              });
              break;
            }
            if (next.done) break;

            const resultMsg: {
              type: 'data';
              data: unknown;
              id?: string;
            } = { type: 'data', data: next.value };
            if (isTrackedEnvelope(next.value)) {
              const [eventId, eventData] = next.value;
              resultMsg.id = eventId;
              resultMsg.data = { id: eventId, data: eventData };
            }
            send(peer, { id, jsonrpc, result: resultMsg });
          }
        } finally {
          await iterator.return?.();
          send(peer, { id, jsonrpc, result: { type: 'stopped' } });
          data.abortControllers.delete(id);
        }
      })().catch((cause) => {
        // Last-resort safety net (mirrors the stock adapter's catch): any error
        // thrown above — a procedure throwing, UNSUPPORTED_MEDIA_TYPE,
        // INTERNAL_SERVER_ERROR, BAD_REQUEST, or an unexpected throw — is
        // reported to the client instead of becoming an unhandled rejection.
        const error = getTRPCErrorFromUnknown(cause);
        send(peer, {
          id,
          jsonrpc,
          error: getErrorShape({
            config: router._def._config,
            error,
            type: method,
            path,
            input,
            ctx,
          }),
        });
        data.abortControllers.get(id)?.abort();
        data.abortControllers.delete(id);
      });
    });
  },

  async close(peer) {
    const data = getPeerData(peer);
    clearTimeout(data.inactivity);
    clearTimeout(data.sessionExpiry);
    data.abortControllers.forEach((ac) => ac.abort());
    data.abortControllers.clear();
  },
});
