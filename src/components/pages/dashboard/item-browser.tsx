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
      className='min-w-0 gap-4'
      value={tab}
      onValueChange={(value) =>
        setTypes([value === 'tokens' ? 'tokens' : 'maps'])
      }>
      <div className='pxl-page-heading flex flex-wrap items-center justify-between gap-3 pb-3'>
        <TabsList aria-label={t`Library`} className='min-h-12'>
          <TabsTrigger
            value='maps'
            className='min-h-10 px-2 sm:px-5 sm:text-base'>
            <MapIcon className='hidden min-[375px]:block' aria-hidden />
            {t`Maps`}
          </TabsTrigger>
          <TabsTrigger
            value='tokens'
            className='min-h-10 px-2 sm:px-5 sm:text-base'>
            <Swords className='hidden min-[375px]:block' aria-hidden />
            {t`Tokens`}
          </TabsTrigger>
        </TabsList>
        {tab === 'tokens' ? (
          <div className='flex max-w-full flex-wrap gap-3 max-[375px]:[&_svg]:hidden'>
            <TokenImportDialog className='min-h-10 px-2 sm:px-4' />
            <Button asChild variant='outline' className='min-h-10 px-2 sm:px-4'>
              <Link to='/token/$id' params={{ id: '_new' }}>
                <Plus aria-hidden />
                {t`New token`}
              </Link>
            </Button>
          </div>
        ) : (
          <Button asChild variant='outline' className='min-h-10 px-2 sm:px-4'>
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
