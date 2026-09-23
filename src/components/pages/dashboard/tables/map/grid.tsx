import { useLingui } from '@lingui/react/macro';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { Grid2X2, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { DataGridTable } from '@/components/table';
import { Input } from '@/components/ui/input';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebounce } from '@/hooks/use-debounce';
import { useRefetchQuery } from '@/hooks/use-refetch-bus';
import { RefetchChannel } from '@/utils/refetch-channels';
import { MAP_FETCH_SIZE } from '@/utils/schemas/browsing';
import { mapListInfiniteQueryConfig } from '@/utils/trpc';

import { MapCard } from './card';
import { useMapColumns } from './columns';
import { MapGridSkeleton } from './skeleton';

export default function MapGrid() {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });
  const { mapSearch, mapSorting } = useSearch({
    from: '/_protected/dashboard',
  });
  const { setMapSearch, setMapSorting } = useDashboardBrowserSearch();
  const [localSearch, setLocalSearch] = useState(mapSearch);
  const debouncedSearchString = useDebounce(localSearch, 300);

  useEffect(() => {
    setMapSearch(debouncedSearchString);
  }, [setMapSearch, debouncedSearchString]);

  useEffect(() => {
    setLocalSearch(mapSearch);
  }, [mapSearch]);

  const queryInput = useMemo(
    () => ({
      limit: MAP_FETCH_SIZE,
      search: mapSearch,
      sorting: mapSorting,
    }),
    [mapSorting, mapSearch]
  );

  useRefetchQuery(
    RefetchChannel.mapList,
    trpc.map.list.infiniteQueryOptions(queryInput, mapListInfiniteQueryConfig)
      .queryKey
  );

  const {
    data,
    error,
    fetchNextPage,
    hasNextPage,
    isFetching,
    isFetchingNextPage,
    isLoading,
  } = useInfiniteQuery(
    trpc.map.list.infiniteQueryOptions(queryInput, mapListInfiniteQueryConfig)
  );

  const columns = useMapColumns();
  const maps = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data]
  );
  const totalFetched = maps.length;
  // eslint-disable-next-line react/incompatible-library -- TanStack Table returns non-memoizable functions; React Compiler skips memoizing this component
  const table = useReactTable({
    data: maps,
    columns,
    state: {
      sorting: mapSorting,
    },
    onSortingChange: setMapSorting,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    manualSorting: true,
  });

  return (
    <section className='grid min-h-0 gap-3'>
      <div className='relative w-full sm:max-w-xs'>
        <Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
        <Input
          className='pl-9'
          onChange={(event) => setLocalSearch(event.target.value)}
          placeholder={t`Search maps`}
          value={localSearch}
        />
      </div>
      <DataGridTable
        emptyDescription={t`Create a map or change filters to see results here.`}
        emptyTitle={t`No maps found`}
        error={error?.message}
        fetchNextPage={() => {
          void fetchNextPage();
        }}
        hasNextPage={hasNextPage}
        icon={<Grid2X2 className='size-4' />}
        isFetching={isFetching}
        isFetchingNextPage={isFetchingNextPage}
        isLoading={isLoading}
        renderCard={(row) => <MapCard key={row.id} row={row} />}
        renderSkeleton={() => <MapGridSkeleton />}
        table={table}
        title={t`Maps`}
        totalFetched={totalFetched}
      />
    </section>
  );
}
