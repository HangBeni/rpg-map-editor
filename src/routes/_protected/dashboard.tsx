import { useLingui } from '@lingui/react/macro';
import {
  createFileRoute,
  redirect,
  stripSearchParams,
  useSearch,
} from '@tanstack/react-router';
import { Map as MapIcon, Search } from 'lucide-react';
import { useEffect, useState } from 'react';

import ActionGroup from '@/components/pages/dashboard/action-group';
import ItemBrowser from '@/components/pages/dashboard/item-browser';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDebounce } from '@/hooks/use-debounce';
import { useMapBrowserSearch } from '@/hooks/use-map-browser-search';
import { getUserQueryOptions } from '@/utils/auth-utils';
import {
  type DashboardItemType,
  mapBrowsingSearchDefaults,
  mapBrowsingSearchSchema,
} from '@/utils/schemas/browsing';
import { mapListInfiniteQueryConfig } from '@/utils/trpc';

export const Route = createFileRoute('/_protected/dashboard')({
  validateSearch: mapBrowsingSearchSchema,
  search: {
    middlewares: [stripSearchParams(mapBrowsingSearchDefaults)],
  },
  beforeLoad: async ({ context: { queryClient, trpc } }) => {
    await queryClient.ensureInfiniteQueryData(
      trpc.map.list.infiniteQueryOptions(
        mapBrowsingSearchDefaults,
        mapListInfiniteQueryConfig
      )
    );
    const auth = await queryClient.ensureQueryData(getUserQueryOptions());
    if (!auth?.user) {
      throw redirect({ to: '/login' });
    }
    return { auth };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { t } = useLingui();
  const { setSearchString, setType } = useMapBrowserSearch();
  const { type, search } = useSearch({ from: '/_protected/dashboard' });
  const [localSearch, setSearch] = useState(search);
  const debouncedSearchString = useDebounce(localSearch, 300);

  useEffect(() => {
    setSearchString(debouncedSearchString);
  }, [setSearchString, debouncedSearchString]);

  return (
    <div className='p-3'>
      <div className='flex w-full flex-col gap-6'>
        <div className='flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-center lg:justify-between'>
          <div className='flex flex-col gap-2 sm:flex-row'>
            <div className='relative'>
              <Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
              <Input
                className='pl-9'
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t`Search maps`}
                value={localSearch}
              />
            </div>
            <Select
              onValueChange={(value) => setType(value as DashboardItemType)}
              value={type}>
              <SelectTrigger className='h-9 w-full sm:w-40'>
                <SelectValue placeholder={t`Type`} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='maps'>
                  <MapIcon className='size-4' />
                  {t`Maps`}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <ActionGroup />
        </div>

        <div className='grid gap-4'>
          <ItemBrowser />
          {/*Aside latest activity island*/}
          <aside />
        </div>
      </div>
    </div>
  );
}
