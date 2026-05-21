import { useNavigate, useSearch } from '@tanstack/react-router';
import type { OnChangeFn, SortingState } from '@tanstack/react-table';
import { useCallback } from 'react';

import type {
  DashboardItemType,
  MapBrowsingSearch,
} from '@/utils/schemas/browsing';
import { isMapTableSortColumn } from '@/utils/schemas/browsing';

export function useMapBrowserSearch() {
  const basedSearchQuery = useSearch({
    from: '/_protected/dashboard',
  });

  const navigate = useNavigate();

  const setSearchState = useCallback(
    (next: Partial<MapBrowsingSearch>) => {
      return navigate({
        to: '.',
        replace: true,
        search: (old) => ({
          ...old,
          ...next,
        }),
      });
    },
    [navigate]
  );

  const setSearchString = useCallback(
    (value: string) => setSearchState({ search: value }),
    [setSearchState]
  );

  const setType = useCallback(
    (value: DashboardItemType) => setSearchState({ type: value }),
    [setSearchState]
  );

  const setSorting: OnChangeFn<SortingState> = useCallback(
    (updaterOrValue) => {
      const nextSorting =
        typeof updaterOrValue === 'function'
          ? updaterOrValue(basedSearchQuery.sorting)
          : updaterOrValue;
      const safeSorting: MapBrowsingSearch['sorting'] = nextSorting.flatMap(
        (sortingRule) =>
          isMapTableSortColumn(sortingRule.id)
            ? [
                {
                  id: sortingRule.id,
                  desc: sortingRule.desc,
                },
              ]
            : []
      );

      return setSearchState({ sorting: safeSorting });
    },
    [basedSearchQuery.sorting, setSearchState]
  );

  return {
    setSearchString,
    setSorting,
    setType,
  };
}
