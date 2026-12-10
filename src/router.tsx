import type { I18n } from '@lingui/core';
import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import type { QueryClient as QueryClientCore } from '@tanstack/query-core';
import { DbClient, DbProvider } from '@tanstack/react-db';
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
import { clientEnv } from '@/utils/client-env';
import { dynamicActivate } from '@/utils/lingui/i18n';
import { getLocaleFromRequest } from '@/utils/lingui/i18n.server';

export const getBaseUrl = () => {
  if (typeof window !== 'undefined') {
    return '';
  }
  return clientEnv.VITE_PUBLIC_AUTH_BASE_URL.replace(/\/$/, '');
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
  dbClient: DbClient;
  trpc: TRPCProxy;
  trpcClient: TRPCClient<AppRouter>;
  auth: AuthType | null;
  i18n: I18n;
}

const dehydrate = createServerOnlyFn((dbClient: DbClient) => {
  const request = getRequest();
  return {
    locale: getLocaleFromRequest(request),
    dbState: superjson.serialize(dbClient.dehydrate()),
  };
});

export function getRouter() {
  const queryClient = makeQueryClient();
  const dbClient = new DbClient();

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
    context: { queryClient, dbClient, trpc, trpcClient, i18n, auth: null },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultErrorComponent: DefaultCatchBoundary,
    defaultNotFoundComponent: NotFoundComponent,
    defaultPendingComponent: Loader,
    defaultViewTransition: true,
    scrollRestoration: true,
    defaultStructuralSharing: true,
    dehydrate: () => dehydrate(dbClient),
    hydrate: async (dehydrated) => {
      dbClient.hydrate(superjson.deserialize(dehydrated.dbState));
      await dynamicActivate(dehydrated.locale);
    },
    Wrap: (props) => {
      return (
        <I18nProvider i18n={i18n}>
          <TRPCProvider queryClient={queryClient} trpcClient={trpcClient}>
            <DbProvider client={dbClient}>{props.children}</DbProvider>
          </TRPCProvider>
        </I18nProvider>
      );
    },
  });

  router.serverSsrLifecycle = {
    onServerSsrAttach: [
      (serverSsr) => {
        serverSsr.onCleanup(() => {
          void dbClient.cleanup().catch(console.error);
        });
      },
    ],
  };

  setupRouterSsrQueryIntegration({
    router,
    queryClient: queryClient as unknown as QueryClientCore,
    handleRedirects: true,
    wrapQueryClient: true,
  });

  return router;
}
