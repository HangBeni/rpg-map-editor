import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { useMemo } from 'react';

import { useMapBrowserSearch } from '@/hooks/use-map-browser-search';

import { useMapColumns } from './map-columns';
import { MapTable } from './map-table';

const MAP_FETCH_SIZE = 1;

export default function MapGrid() {
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });
  const { search, sorting, type } = useSearch({
    from: '/_protected/dashboard',
  });
  const { setSorting } = useMapBrowserSearch();
  const queryInput = useMemo(
    () => ({
      limit: MAP_FETCH_SIZE,
      search,
      sorting,
      type,
    }),
    [sorting, type, search]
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
    trpc.map.list.infiniteQueryOptions(queryInput, {
      initialCursor: 0,
      getNextPageParam: (lastPage) => lastPage.nextCursor,
      refetchOnWindowFocus: false,
      placeholderData: keepPreviousData,
    })
  );

  const columns = useMapColumns();
  const maps = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data]
  );
  const totalRowCount = data?.pages[0]?.meta.totalRowCount ?? 0;
  const totalFetched = maps.length;
  const table = useReactTable({
    data: maps,
    columns,
    state: {
      sorting,
    },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getRowId: (row) => row.id,
    manualSorting: true,
  });

  return (
    <div className='grid min-h-0 gap-4'>
      <MapTable
        error={error?.message}
        fetchNextPage={() => {
          void fetchNextPage();
        }}
        hasNextPage={hasNextPage}
        isFetchingNextPage={isFetchingNextPage}
        isFetching={isFetching}
        isLoading={isLoading}
        table={table}
        totalFetched={totalFetched}
        totalRowCount={totalRowCount}
      />
    </div>
  );
}
