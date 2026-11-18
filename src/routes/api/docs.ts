import { createFileRoute } from '@tanstack/react-router';

import { auth } from '@/auth';

const title = 'Realm Forge';

export const Route = createFileRoute('/api/docs')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const session = await auth.api.getSession({ headers: request.headers });

        if (!import.meta.env.DEV && !session) {
          return Response.json({ message: 'Unauthorized' }, { status: 401 });
        }

        return new Response(
          `
          <!doctype html>
          <html>
            <head>
              <title>${title} API Docs</title>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1" />
              <script>
                document.documentElement.classList.toggle(
                  'dark',
                  localStorage.theme === 'dark' ||
                    (!('theme' in localStorage) &&
                      window.matchMedia('(prefers-color-scheme: dark)').matches)
                );
              </script>
              <style>
                :root { color-scheme: light; background: #fff; }
                .dark { color-scheme: dark; background: #0e1013; }
                body { margin: 0; }
                #ws-docs {
                  max-width: 860px;
                  margin: 48px auto 96px;
                  font-family: system-ui, -apple-system, sans-serif;
                  color: #111;
                  line-height: 1.6;
                }
                .dark #ws-docs { color: #e6e6e6; }
              </style>
            </head>
            <body>
              <section id="ws-docs">
                <h2
                  style="font-size:18px;margin:0 0 8px"
                >
                  WebSocket subscriptions (not in the OpenAPI spec)
                </h2>
                <p style="margin:0 0 16px">
                  OpenAPI 3 cannot express streams, so the two tRPC
                  subscriptions are omitted from the spec above (they are
                  listed in <code>x-excluded-routes</code>). Both run over the
                  single lazy WebSocket at <code>/api/trpc/ws</code>: it opens
                  on the first subscription, closes after ~1s of inactivity,
                  pings every 15s, and reconnects automatically.
                </p>

                <h3 style="font-size:15px;margin:24px 0 8px">
                  <code>sync.listen</code> &mdash; editor sync
                </h3>
                <ul style="margin:0 0 16px;padding-left:20px">
                  <li>
                    Input: <code>{ mapId?, templateId?, clientId? }</code>
                    (all optional). A given map or template must be accessible,
                    otherwise FORBIDDEN. Giving one registers presence for it.
                  </li>
                  <li>
                    First message: <code>{ channel: null, presence?,
                    templatePresence? }</code> &mdash; request a full refresh,
                    plus the current presence lists.
                  </li>
                  <li>
                    Further messages: <code>{ channel, key?, presence?,
                    templatePresence? }</code> &mdash; an invalidation hint.
                    The client re-reads the matching authorized query; a
                    <code>null</code> channel (collection reset) means refresh
                    everything. GM-only channels are only sent to owner/GM.
                  </li>
                </ul>

                <h3 style="font-size:15px;margin:24px 0 8px">
                  <code>session-screen.listen</code> &mdash; play screen sync
                </h3>
                <ul style="margin:0;padding-left:20px">
                  <li>
                    Input: <code>{ sessionId, clientId? }</code>; the caller
                    needs session access.
                  </li>
                  <li>
                    Yields <code>{ kind: 'refresh', channel }</code> whenever
                    something the screen shows changes. A
                    <code>null</code> channel is a full refresh (sent on
                    connect, on collection reset, and when the session's
                    current map switches) &mdash; re-fetch
                    <code>session-screen/get-state</code> and
                    <code>get-chunks</code>.
                  </li>
                </ul>
              </section>
              <div id="app"></div>
              <script src="/api-reference.js"></script>
              <script>
                Scalar.createApiReference('#app', [
                  { title: '${title}', url: '/api/trpc/openapi/json' },
                  { title: 'Better Auth', url: '/api/auth/openapi/json' },
                ]);
              </script>
            </body>
          </html>
          `,
          { headers: { 'Content-Type': 'text/html' } }
        );
      },
    },
  },
});
