import { useLingui } from '@lingui/react/macro';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { Search, Swords } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { DataGridTable } from '@/components/table';
import { Input } from '@/components/ui/input';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebounce } from '@/hooks/use-debounce';
import { useRefetchQuery } from '@/hooks/use-refetch-bus';
import { RefetchChannel } from '@/utils/refetch-channels';
import { TOKEN_FETCH_SIZE } from '@/utils/schemas/browsing';
import { tokenTemplateListInfiniteQueryConfig } from '@/utils/trpc';

import { TokenCard } from './card';
import { useTokenColumns } from './columns';
import { TokenGridSkeleton } from './skeleton';

export default function TokenGrid() {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });
  const { tokenSearch, tokenSorting } = useSearch({
    from: '/_protected/dashboard',
  });
  const { setTokenSearch, setTokenSorting } = useDashboardBrowserSearch();
  const [localSearch, setLocalSearch] = useState(tokenSearch);
  const debouncedSearchString = useDebounce(localSearch, 300);

  useEffect(() => {
    setTokenSearch(debouncedSearchString);
  }, [setTokenSearch, debouncedSearchString]);

  useEffect(() => {
    setLocalSearch(tokenSearch);
  }, [tokenSearch]);

  const queryInput = useMemo(
    () => ({
      limit: TOKEN_FETCH_SIZE,
      search: tokenSearch,
      sorting: tokenSorting,
    }),
    [tokenSorting, tokenSearch]
  );

  useRefetchQuery(
    RefetchChannel.tokenTemplateList,
    trpc.tokenTemplate.list.infiniteQueryOptions(
      queryInput,
      tokenTemplateListInfiniteQueryConfig
    ).queryKey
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
    trpc.tokenTemplate.list.infiniteQueryOptions(
      queryInput,
      tokenTemplateListInfiniteQueryConfig
    )
  );

  const columns = useTokenColumns();
  const tokens = useMemo(
    () => data?.pages.flatMap((page) => page.data) ?? [],
    [data]
  );
  const totalFetched = tokens.length;
  // eslint-disable-next-line react/incompatible-library -- TanStack Table returns non-memoizable functions; React Compiler skips memoizing this component
  const table = useReactTable({
    data: tokens,
    columns,
    state: {
      sorting: tokenSorting,
    },
    onSortingChange: setTokenSorting,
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
          placeholder={t`Search tokens`}
          value={localSearch}
        />
      </div>
      <DataGridTable
        emptyDescription={t`Create a token template or change filters to see results here.`}
        emptyTitle={t`No tokens found`}
        error={error?.message}
        fetchNextPage={() => {
          void fetchNextPage();
        }}
        hasNextPage={hasNextPage}
        icon={<Swords className='size-4' />}
        isFetching={isFetching}
        isFetchingNextPage={isFetchingNextPage}
        isLoading={isLoading}
        renderCard={(row) => <TokenCard key={row.id} row={row} />}
        renderSkeleton={() => <TokenGridSkeleton />}
        table={table}
        title={t`Tokens`}
        totalFetched={totalFetched}
      />
    </section>
  );
}
