# Realtime transport evaluation

## Recommendation

Keep the current WebSocket transport for now. SSE is a good simplification
candidate, but switching the link alone does not preserve this application's
presence and session-expiry behavior. Prototype those behaviors and verify them
through the real Nitro/Caddy/browser path before replacing the adapter.

Both options retain PostgreSQL `LISTEN`/`NOTIFY`, the application event bus,
tRPC subscriptions, `useSubscription`, and collection refreshes.

## What the code and probes show

| Concern                                 | Current WebSocket                                                                                                                             | tRPC SSE candidate                                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Transport implementation                | Custom Nitro adapter; the client uses `wsLink`.                                                                                               | Built-in `httpSubscriptionLink` and the existing tRPC fetch adapter.                                                                           |
| Reconnect recovery                      | A new subscription sends a full-refresh event.                                                                                                | The same subscription sends that event on a new request; no durable event replay is required for this design.                                  |
| Ordinary disconnect                     | Aborts subscriptions and unregisters presence.                                                                                                | Cancelling the in-process fetch stream also aborted the subscription and unregistered presence. Real proxy and browser behavior is unverified. |
| Silent peer                             | Client PINGs renew the server's 45-second inactivity timer.                                                                                   | Server-to-client pings and client-side inactivity detection do not themselves tell the server whether a client is still alive.                 |
| Session expiry                          | The socket closes at the authenticated session's expiry.                                                                                      | The HTTP procedure checks the session when the request starts; an already-open stream needs its own expiry handling.                           |
| Early authentication-session revocation | The server rechecks the uncached session every 15 seconds and closes invalid sockets. A stalled check closes the socket at the next interval. | A stream needs its own revocation handling.                                                                                                    |
| Presence-dependent features             | Presence owns template editing state and per-tab audio readiness.                                                                             | A reconnect unregisters and recreates presence. A fixed maximum stream duration would do this even for healthy clients.                        |
| Connections                             | Subscriptions in a tab share one WebSocket.                                                                                                   | Each subscription uses an EventSource. HTTP/1.1 browser connection limits can matter across tabs; HTTP/2 multiplexes streams.                  |

The app's HTTP context currently allows Better Auth's five-minute cookie cache;
the WebSocket context bypasses that cache and disables session renewal both on
open and for its periodic checks. The timer runs independently of client PINGs because tRPC postpones
PINGs when subscription events are arriving. This costs one database-backed
session check every 15 seconds per connected tab. A switch must preserve the
intended revalidation behavior rather than simply reuse the HTTP context.

## Probe results

Run `bun test ./src/tests/transport/sse.probe.ts` separately. It uses the actual
`sync.listen`, presence store, and tRPC fetch adapter with controlled access
checks and a middleware matching the app's expiry check; it does not start a
server or browser. It checks that:

- SSE delivers a keyed event and cleans up presence on cancellation.
- A forced stream timeout releases a template lock and clears per-tab audio
  readiness until the client reports them again.
- Server-sent pings do not remove a client merely because it stops consuming
  events. This simulates a stalled reader, not a real network failure.
- A stream can still deliver an event after the mocked session expires when
  expiry is checked only at subscription start, as in the existing middleware.

The probe shortens stream timings to milliseconds. It does not validate browser
EventSource, WebSocket-to-SSE migration, cookies, network partitions, Nitro,
Caddy, or shared audio playback.

## If SSE is pursued

1. Define how the server detects a silent client and expires presence without
   periodically disconnecting healthy streams. A client heartbeat and lease is
   one option, but adds HTTP traffic and state.
2. End streams at session expiry and decide how often to revalidate sessions;
   preserve the WebSocket context's cookie-cache bypass where needed.
3. Verify cancellation, reconnect snapshots, editing locks, duplicate tabs and
   audio readiness, including network loss and proxy restarts.
4. Test the deployed Caddy path and local HTTP/1.1 with several tabs before
   removing the WebSocket adapter. Caddy documents immediate flushing for
   `text/event-stream`, but this does not prove this deployment's behavior.

Sources: [tRPC subscriptions](https://trpc.io/docs/server/subscriptions),
[Caddy reverse proxy streaming](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy),
[MDN SSE connection limits](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events).
