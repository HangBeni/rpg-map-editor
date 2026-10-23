/// <reference types="vite/client" />
import { msg } from '@lingui/core/macro';
import { TanStackDevtools } from '@tanstack/react-devtools';
import { FormDevtoolsPanel } from '@tanstack/react-form-devtools';
import { HotkeysDevtoolsPanel } from '@tanstack/react-hotkeys-devtools';
import { ReactQueryDevtoolsPanel } from '@tanstack/react-query-devtools';
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  useLocation,
  Scripts,
} from '@tanstack/react-router';
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import type * as React from 'react';

import { FormSaveHotkey } from '@/components/app-form';
import { ThemeProvider } from '@/components/theme-provider';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { RouterAppContext } from '@/router';
import appCss from '@/styles/index.css?url';
import { getUserQueryOptions } from '@/utils/auth-utils';

export const Route = createRootRouteWithContext<RouterAppContext>()({
  beforeLoad: async ({ context: { queryClient } }) => {
    const auth = await queryClient.query(getUserQueryOptions());
    return { auth };
  },
  loader: async ({ context: { i18n } }) => {
    return { title: `Realm Forge — ${i18n._(msg`RPG map editor`)}` };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: loaderData?.title,
      },
      { name: 'application-name', content: 'Realm Forge' },
      { name: 'theme-color', content: '#1c1927' },
      { name: 'robots', content: 'noindex, follow' },
    ],
    links: [
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossOrigin: 'anonymous',
      },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400..900&family=Figtree:wght@300..900&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.ico' },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', type: 'image/png', sizes: '96x96', href: '/favicon.png' },
      {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
      { rel: 'manifest', href: '/site.webmanifest' },
    ],
  }),
  shellComponent: RootComponent,
});

function RootComponent() {
  const { i18n } = Route.useRouteContext();
  return (
    <RootDocument locale={i18n.locale}>
      <Outlet />
    </RootDocument>
  );
}

function RootDocument({
  children,
  locale,
}: {
  children: React.ReactNode;
  locale: string;
}) {
  const screen = useLocation().pathname.startsWith('/session-screen/');
  return (
    <html lang={locale} className='pxl' suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className='antialiased'>
        <FormSaveHotkey />
        <ThemeProvider defaultTheme='system'>
          <TooltipProvider>{children}</TooltipProvider>
        </ThemeProvider>
        {!screen && (
          <TanStackDevtools
            plugins={[
              {
                name: 'TanStack Query',
                render: <ReactQueryDevtoolsPanel />,
              },
              {
                name: 'TanStack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
              {
                name: 'TanStack Form',
                render: <FormDevtoolsPanel />,
              },
              {
                name: 'TanStack Hotkeys',
                render: <HotkeysDevtoolsPanel devtoolsOpen theme='dark' />,
              },
            ]}
          />
        )}
        <Scripts />
        <Toaster />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
