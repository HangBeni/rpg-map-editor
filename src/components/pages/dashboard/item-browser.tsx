import { useLingui } from '@lingui/react/macro';
import { Link, useSearch } from '@tanstack/react-router';
import { Map as MapIcon, Plus, Swords } from 'lucide-react';

import { TokenImportDialog } from '@/components/pages/token-template/token-import-dialog';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';

import MapGrid from './tables/map/grid';
import TokenGrid from './tables/token/grid';

export default function ItemBrowser() {
  const { t } = useLingui();
  const { types } = useSearch({
    from: '/_protected/dashboard',
  });
  const { setTypes } = useDashboardBrowserSearch();
  const tab = types.length === 1 && types[0] === 'tokens' ? 'tokens' : 'maps';

  return (
    <Tabs
      className='min-w-0 gap-4 sm:gap-5'
      value={tab}
      onValueChange={(value) =>
        setTypes([value === 'tokens' ? 'tokens' : 'maps'])
      }>
      <div className='flex flex-wrap items-center justify-between gap-x-2 gap-y-3 border-b'>
        <TabsList
          aria-label={t`Library`}
          variant='line'
          className='dashboard-tabs min-h-14 sm:min-h-16'>
          <TabsTrigger
            value='maps'
            className='min-h-14 px-1 text-base font-semibold sm:min-h-16 sm:px-3 sm:text-xl'>
            <MapIcon className='hidden size-5 min-[375px]:block' aria-hidden />
            {t`Maps`}
          </TabsTrigger>
          <TabsTrigger
            value='tokens'
            className='min-h-14 px-1 text-base font-semibold sm:min-h-16 sm:px-3 sm:text-xl'>
            <Swords className='hidden size-5 min-[375px]:block' aria-hidden />
            {t`Tokens`}
          </TabsTrigger>
        </TabsList>
        {tab === 'tokens' ? (
          <div className='flex max-w-full flex-wrap gap-3 max-sm:w-full max-sm:pb-3 max-[375px]:[&_svg]:hidden'>
            <TokenImportDialog className='min-h-10 grow px-2 sm:px-4' />
            <Button
              asChild
              className='min-h-10 grow px-2 font-semibold sm:px-4'>
              <Link to='/token/$id' params={{ id: '_new' }}>
                <Plus aria-hidden />
                {t`New token`}
              </Link>
            </Button>
          </div>
        ) : (
          <Button asChild className='min-h-10 px-2 font-semibold sm:px-4'>
            <Link to='/map/$id' params={{ id: '_new' }}>
              <Plus aria-hidden />
              {t`New map`}
            </Link>
          </Button>
        )}
      </div>
      <TabsContent
        value='maps'
        forceMount
        className='min-w-0 data-[state=inactive]:hidden'>
        <MapGrid />
      </TabsContent>
      <TabsContent
        value='tokens'
        forceMount
        className='min-w-0 data-[state=inactive]:hidden'>
        <TokenGrid />
      </TabsContent>
    </Tabs>
  );
}
