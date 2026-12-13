import { useLingui } from '@lingui/react/macro';
import {
  ClientOnly,
  createFileRoute,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router';
import { Dices } from 'lucide-react';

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
  const sync = useCollectionSync();

  return (
    <>
      <CollectionSyncStatus state={sync} />
      <header className='relative isolate border-b-2 border-(--pxl-edge) bg-[#1c192e] text-[#fff4db]'>
        <img
          alt=''
          data-pixel
          src='/dashboard/game-table.png'
          className='absolute inset-0 -z-10 size-full object-cover object-[67%_top] min-[1720px]:object-fill'
        />
        <div className='absolute inset-0 -z-10 bg-linear-to-r from-[#161326]/95 via-[#161326]/65 via-45% to-transparent to-65% sm:via-[#161326]/35 sm:via-35% sm:to-55% lg:hidden' />
        <div className='mx-auto flex min-h-36 max-w-360 flex-col items-start justify-center gap-4 px-4 py-5 sm:min-h-44 sm:gap-5 sm:px-8 lg:min-h-48 lg:px-16 xl:min-h-[min(14vw,15rem)]'>
          <h1 className='font-ornament text-2xl tracking-tight text-shadow-lg min-[375px]:text-3xl sm:text-5xl lg:text-6xl'>
            {t`Game table`}
          </h1>
          <GameSessionDialog
            trigger={
              <Button
                type='button'
                className='min-h-10 bg-[#e9bd65] px-3 font-semibold text-[#24182d] hover:bg-[#ffda83] sm:px-5 sm:text-base'>
                <Dices aria-hidden className='size-5' />
                {t`New session`}
              </Button>
            }
          />
        </div>
      </header>
      <div className='mx-auto flex max-w-360 min-w-0 flex-col gap-5 px-4 pt-4 pb-12 sm:gap-6 sm:px-8 sm:pt-6 lg:px-16'>
        <ClientOnly>
          <SessionList />
        </ClientOnly>
        <ItemBrowser />
      </div>
    </>
  );
}
