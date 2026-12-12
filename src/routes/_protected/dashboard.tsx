import { useLingui } from '@lingui/react/macro';
import {
  ClientOnly,
  createFileRoute,
  redirect,
  stripSearchParams,
  useRouteContext,
} from '@tanstack/react-router';
import { Play } from 'lucide-react';

import { CollectionSyncStatus } from '@/components/collection-sync-status';
import GameSessionDialog from '@/components/pages/dashboard/game-session-dialog';
import ItemBrowser from '@/components/pages/dashboard/item-browser';
import { SessionList } from '@/components/pages/dashboard/session-list';
import { Button } from '@/components/ui/button';
import { useCollectionSync } from '@/hooks/use-collection-sync';
import { getUserQueryOptions } from '@/utils/auth-utils';
import {
  MAP_FETCH_SIZE,
  type ItemVisibility,
  type MapTableSortColumn,
  type TokenTableSortColumn,
  mapBrowsingSearchDefaults,
  mapBrowsingSearchSchema,
  tokenBrowsingSearchDefaults,
  tokenBrowsingSearchSchema,
} from '@/utils/schemas/browsing';
import {
  mapListInfiniteQueryConfig,
  tokenTemplateListInfiniteQueryConfig,
} from '@/utils/trpc';

const dashboardMapPrefetch = {
  search: '',
  sorting: [{ id: 'updatedAt' as MapTableSortColumn, desc: true }],
  visibility: 'all' as ItemVisibility,
  limit: MAP_FETCH_SIZE,
};

const dashboardTokenPrefetch = {
  search: '',
  sorting: [{ id: 'updatedAt' as TokenTableSortColumn, desc: true }],
  visibility: 'all' as ItemVisibility,
};

export const Route = createFileRoute('/_protected/dashboard')({
  validateSearch: mapBrowsingSearchSchema
    .and(tokenBrowsingSearchSchema)
    .transform((search) => {
      // Older token search links predate the collection tabs.
      if (
        search.types.length !== 1 &&
        search.tokenSearch &&
        !search.mapSearch
      ) {
        return { ...search, types: ['tokens' as const] };
      }
      return search;
    }),
  search: {
    middlewares: [
      stripSearchParams({
        ...mapBrowsingSearchDefaults,
        ...tokenBrowsingSearchDefaults,
      }),
    ],
  },
  beforeLoad: async ({ cause, context: { queryClient, trpc } }) => {
    const auth = await queryClient.query(getUserQueryOptions());
    if (!auth?.user) {
      throw redirect({ to: '/login' });
    }
    // Mounted grids already fetch their own search and filter changes.
    if (cause === 'stay') return { auth };
    await Promise.all([
      queryClient.infiniteQuery(
        trpc.map.list.infiniteQueryOptions(
          dashboardMapPrefetch,
          mapListInfiniteQueryConfig
        )
      ),
      queryClient.infiniteQuery(
        trpc.tokenTemplate.list.infiniteQueryOptions(
          dashboardTokenPrefetch,
          tokenTemplateListInfiniteQueryConfig
        )
      ),
    ]);
    return { auth };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { auth } = useRouteContext({ from: '/_protected/dashboard' });
  const sync = useCollectionSync();

  return (
    <>
      <CollectionSyncStatus state={sync} />
      <div className='mx-auto flex w-full max-w-400 min-w-0 flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-7 lg:px-10 lg:py-7'>
        <header className='flex flex-wrap items-center justify-between gap-3'>
          <h1 className='text-xl tracking-tight min-[360px]:text-2xl sm:text-4xl'>{t`Dashboard`}</h1>
          <GameSessionDialog
            trigger={
              <Button type='button' className='min-h-10 px-3 sm:px-4'>
                <Play aria-hidden />
                {t`New session`}
              </Button>
            }
          />
        </header>
        <ClientOnly>
          <SessionList />
        </ClientOnly>
        <ItemBrowser />
        <footer className='flex items-center justify-between gap-4 border-t pt-4 text-xs text-muted-foreground'>
          <span className='shrink-0'>Realm Forge · 2026</span>
          <span className='truncate'>{auth.user.name}</span>
        </footer>
      </div>
    </>
  );
}
