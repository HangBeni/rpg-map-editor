import type { I18n } from '@lingui/core';
import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { QueryClient } from '@tanstack/react-query';
import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { createIsomorphicFn, createServerOnlyFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import {
  createTRPCClient,
  createWSClient,
  httpBatchStreamLink,
  loggerLink,
  splitLink,
  wsLink,
} from '@trpc/client';
import type { TRPCClient } from '@trpc/client';
import {
  createTRPCOptionsProxy,
  type TRPCOptionsProxy,
} from '@trpc/tanstack-react-query';
import superjson from 'superjson';

import DefaultCatchBoundary from '@/components/default-catch-boundary';
import NotFoundComponent from '@/components/not-found';
import { Loader } from '@/components/ui/loader';
import { routeTree } from '@/routeTree.gen';
import { TRPCProvider } from '@/trpc/client';
import { makeQueryClient } from '@/trpc/query-client';
import type { AppRouter } from '@/trpc/routers';
import type { AuthType } from '@/utils/auth-utils';
import { dynamicActivate } from '@/utils/lingui/i18n';
import { getLocaleFromRequest } from '@/utils/lingui/i18n.server';

export const getBaseUrl = () => {
  if (typeof window !== 'undefined') {
    return '';
  }
  return `http://localhost:${process.env.PORT ?? 3000}`;
};

export const getRequestHeaders = createIsomorphicFn()
  .server(() => {
    const { headers } = getRequest();
    return Object.fromEntries(headers);
  })
  // Same-origin browser requests already include cookies; avoid a header RPC.
  .client(() => ({}));

export type TRPCProxy = TRPCOptionsProxy<AppRouter>;
export interface RouterAppContext {
  queryClient: QueryClient;
  trpc: TRPCProxy;
  trpcClient: TRPCClient<AppRouter>;
  auth: AuthType | null;
  i18n: I18n;
}

const dehydrate = createServerOnlyFn(() => {
  const request = getRequest();
  return {
    locale: getLocaleFromRequest(request),
  };
});

export function getRouter() {
  const queryClient = makeQueryClient();

  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      loggerLink({
        enabled: (op) => op.direction === 'down' && op.result instanceof Error,
      }),
      splitLink({
        condition: (operation) => operation.type === 'subscription',
        true: wsLink({
          transformer: superjson,
          client: createWSClient({
            url: () => {
              const url = new URL('/api/trpc/ws', window.location.href);
              url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
              return url.toString();
            },
            lazy: { enabled: true, closeMs: 1_000 },
            keepAlive: {
              enabled: true,
              intervalMs: 15_000,
              pongTimeoutMs: 5_000,
            },
          }),
        }),
        false: httpBatchStreamLink({
          transformer: superjson,
          url: `${getBaseUrl()}/api/trpc`,
          async headers() {
            return getRequestHeaders();
          },
        }),
      }),
    ],
  });

  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });

  const router = createTanStackRouter({
    routeTree,
    context: { queryClient, trpc, trpcClient, i18n, auth: null },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: DefaultCatchBoundary,
    defaultNotFoundComponent: NotFoundComponent,
    defaultPendingComponent: Loader,
    scrollRestoration: true,
    defaultStructuralSharing: true,
    dehydrate,
    hydrate: (dehydrated) => dynamicActivate(dehydrated.locale),
    Wrap: (props) => {
      return (
        <I18nProvider i18n={i18n}>
          <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
            {props.children}
          </TRPCProvider>
        </I18nProvider>
      );
    },
  });

  // Global view transitions: cross-fade on navigation in browsers with the
  // View Transitions API (Chrome/Edge). No-op elsewhere.
  if (
    typeof document !== 'undefined' &&
    typeof document.startViewTransition === 'function'
  ) {
    const startViewTransition = document.startViewTransition.bind(document);
    const navigate = router.navigate.bind(router);
    type NavOpts = Parameters<typeof navigate>[0];
    router.navigate = ((opts: NavOpts) => {
      let done: Promise<void> | undefined;
      // The callback runs synchronously (before-snapshot first) and the
      // transition waits for the navigation promise before the after-snapshot.
      startViewTransition(() => {
        done = navigate(opts);
      });
      return done!;
    }) as unknown as typeof router.navigate;
  }

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
    handleRedirects: true,
    wrapQueryClient: true,
  });

  return router;
}
