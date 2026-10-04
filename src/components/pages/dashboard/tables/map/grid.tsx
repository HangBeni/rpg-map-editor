import { t } from '@lingui/core/macro';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { Grid2X2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { SectionGrid } from '@/components/pages/dashboard/section-grid';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebounce } from '@/hooks/use-debounce';
import {
  MAP_FETCH_SIZE,
  type ItemVisibility,
  type MapTableSortColumn,
} from '@/utils/schemas/browsing';
import { mapListInfiniteQueryConfig } from '@/utils/trpc';

import { MapCard } from './card';
import { MapGridSkeleton } from './skeleton';

type MapSorting = { id: MapTableSortColumn; desc: boolean }[];

const sortToSorting: Record<string, MapSorting> = {
  name: [{ id: 'name', desc: false }],
  oldest: [{ id: 'createdAt', desc: false }],
  recent: [{ id: 'updatedAt', desc: true }],
};

export default function MapGrid() {
  const { trpc } = useRouteContext({ from: '/_protected/dashboard' });
  const { mapSearch } = useSearch({ from: '/_protected/dashboard' });
  const { setMapSearch } = useDashboardBrowserSearch();
  const [localSearch, setLocalSearch] = useState(mapSearch);
  const [prevMapSearch, setPrevMapSearch] = useState(mapSearch);
  const [visibility, setVisibility] = useState<ItemVisibility>('all');
  const [sort, setSort] = useState('recent');
  const debouncedSearchString = useDebounce(localSearch, 300);

  if (mapSearch !== prevMapSearch) {
    setPrevMapSearch(mapSearch);
    setLocalSearch(mapSearch);
  }

  useEffect(() => {
    setMapSearch(debouncedSearchString);
  }, [setMapSearch, debouncedSearchString]);

  const queryInput = useMemo(
    () => ({
      search: mapSearch,
      sorting: sortToSorting[sort] ?? sortToSorting.recent,
      visibility,
      limit: MAP_FETCH_SIZE,
    }),
    [mapSearch, sort, visibility]
  );

  const query = useInfiniteQuery(
    trpc.map.list.infiniteQueryOptions(queryInput, mapListInfiniteQueryConfig)
  );

  const count = query.data?.pages.at(-1)?.meta.totalRowCount ?? 0;

  return (
    <SectionGrid
      count={count}
      emptyDescription={t`Create a map or change filters to see results here.`}
      emptyTitle={t`No maps found`}
      endMessage={t`No more loadable maps`}
      icon={Grid2X2}
      onSearchChange={setLocalSearch}
      onSortChange={setSort}
      onVisibilityChange={setVisibility}
      query={query}
      renderCard={(map) => <MapCard key={map.id} map={map} />}
      renderSkeleton={() => <MapGridSkeleton />}
      searchAriaLabel={t`Search maps`}
      searchPlaceholder={t`Search by name or ID`}
      searchValue={localSearch}
      sortOptions={[
        { value: 'recent', label: t`Recent` },
        { value: 'name', label: t`Name` },
        { value: 'oldest', label: t`Oldest` },
      ]}
      sortValue={sort}
      subtitle={t`Your world maps`}
      title={t`Maps`}
      visibility={visibility}
    />
  );
}
