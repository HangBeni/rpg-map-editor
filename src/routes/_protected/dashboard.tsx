import { useLingui } from '@lingui/react/macro';
import {
  ClientOnly,
  createFileRoute,
  Link,
  redirect,
  stripSearchParams,
  useRouteContext,
} from '@tanstack/react-router';
import { Map as MapIcon, Play, Swords } from 'lucide-react';

import { CollectionSyncStatus } from '@/components/collection-sync-status';
import GameSessionDialog from '@/components/pages/dashboard/game-session-dialog';
import ItemBrowser from '@/components/pages/dashboard/item-browser';
import { SessionList } from '@/components/pages/dashboard/session-list';
import { TokenImportDialog } from '@/components/pages/token-template/token-import-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Loader } from '@/components/ui/loader';
import { useCollectionSync } from '@/hooks/use-collection-sync';
import { cn } from '@/utils';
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
  validateSearch: mapBrowsingSearchSchema.and(tokenBrowsingSearchSchema),
  search: {
    middlewares: [
      stripSearchParams({
        ...mapBrowsingSearchDefaults,
        ...tokenBrowsingSearchDefaults,
      }),
    ],
  },
  beforeLoad: async ({ context: { queryClient, trpc } }) => {
    const auth = await queryClient.query(getUserQueryOptions());
    if (!auth?.user) {
      throw redirect({ to: '/login' });
    }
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
    <div className='flex min-h-full min-w-0 flex-col pb-20 lg:pb-0'>
      <CollectionSyncStatus state={sync} />
      <div className='mx-auto flex w-full max-w-440 flex-1 flex-col gap-8 px-5 py-6 sm:p-8'>
        <header className='pxl-page-heading flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-end sm:justify-between'>
          <div className='space-y-1'>
            <h1 className='text-4xl tracking-tight sm:text-5xl'>
              {t`Your world, ready to explore.`}
            </h1>
            <p className='text-sm text-muted-foreground sm:text-base'>
              {t`Browse your maps and tokens, then jump into a session.`}
            </p>
          </div>
          <div className='flex shrink-0 flex-wrap items-center gap-3'>
            <Link
              to='/map/$id'
              params={{ id: '_new' }}
              className={buttonVariants({ variant: 'outline' })}>
              <MapIcon className={cn('size-4')} />
              {t`New map`}
            </Link>
            <Link
              to='/token/$id'
              params={{ id: '_new' }}
              className={buttonVariants({ variant: 'outline' })}>
              <Swords className={cn('size-4')} />
              {t`New token`}
            </Link>
            <TokenImportDialog />
            <GameSessionDialog
              trigger={
                <Button type='button'>
                  <Play className='size-4' />
                  {t`New session`}
                </Button>
              }
            />
          </div>
        </header>

        <div className='min-w-0 space-y-6'>
          <ClientOnly fallback={<Loader />}>
            <SessionList />
          </ClientOnly>
          <ItemBrowser />
        </div>
      </div>

      <footer className='flex items-center justify-between border-t px-3 py-4 text-xs text-muted-foreground sm:px-6'>
        <span>Realm Forge · 2026</span>
        {auth?.user?.name && <span className='truncate'>{auth.user.name}</span>}
      </footer>
    </div>
  );
}
