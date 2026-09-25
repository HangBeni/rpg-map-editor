import type { I18n } from '@lingui/core';
import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { DbClient, DbProvider } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import { createRouter as createTanStackRouter } from '@tanstack/react-router';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import {
  createTRPCClient,
  httpBatchStreamLink,
  httpSubscriptionLink,
  loggerLink,
  splitLink,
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

export const getRequestHeaders = createServerFn({ method: 'GET' }).handler(
  () => {
    const { headers } = getRequest();
    return Object.fromEntries(headers);
  }
);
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
        true: httpSubscriptionLink({
          transformer: superjson,
          url: `${getBaseUrl()}/api/trpc`,
        }),
        false: httpBatchStreamLink({
          transformer: superjson,
          url: `${getBaseUrl()}/api/trpc`,
          async headers() {
            return await getRequestHeaders();
          },
        }),
      }),
    ],
  });

  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });

  const dbClient = new DbClient({ queryClient, trpcClient });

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
            <DbProvider client={dbClient}>{props.children}</DbProvider>
          </TRPCProvider>
        </I18nProvider>
      );
    },
  });

  setupRouterSsrQueryIntegration({
    router,
    queryClient,
    handleRedirects: true,
    wrapQueryClient: true,
  });

  return router;
}
