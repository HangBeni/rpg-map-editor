import { useNavigate, useSearch } from '@tanstack/react-router';
import type { OnChangeFn, SortingState } from '@tanstack/react-table';
import { useCallback } from 'react';

import type {
  DashboardItemType,
  MapBrowsingSearch,
  TokenBrowsingSearch,
} from '@/utils/schemas/browsing';
import {
  isMapTableSortColumn,
  isTokenTableSortColumn,
} from '@/utils/schemas/browsing';

export function useDashboardBrowserSearch() {
  const currentSearch = useSearch({
    from: '/_protected/dashboard',
  });

  const navigate = useNavigate();

  const setSearchState = useCallback(
    (next: Partial<MapBrowsingSearch> | Partial<TokenBrowsingSearch>) => {
      return navigate({
        to: '.',
        replace: true,
        resetScroll: false,
        search: (old) => ({
          ...old,
          ...next,
        }),
      });
    },
    [navigate]
  );

  const setMapSearch = useCallback(
    (value: string) => setSearchState({ mapSearch: value }),
    [setSearchState]
  );

  const setTokenSearch = useCallback(
    (value: string) => setSearchState({ tokenSearch: value }),
    [setSearchState]
  );

  const setTypes = useCallback(
    (value: DashboardItemType[]) => setSearchState({ types: value }),
    [setSearchState]
  );

  const setMapSorting: OnChangeFn<SortingState> = useCallback(
    (updaterOrValue) => {
      const nextSorting =
        typeof updaterOrValue === 'function'
          ? updaterOrValue(currentSearch.mapSorting)
          : updaterOrValue;
      const safeSorting: MapBrowsingSearch['mapSorting'] = nextSorting.flatMap(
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

      return setSearchState({ mapSorting: safeSorting });
    },
    [currentSearch.mapSorting, setSearchState]
  );

  const setTokenSorting: OnChangeFn<SortingState> = useCallback(
    (updaterOrValue) => {
      const nextSorting =
        typeof updaterOrValue === 'function'
          ? updaterOrValue(currentSearch.tokenSorting)
          : updaterOrValue;
      const safeSorting: TokenBrowsingSearch['tokenSorting'] =
        nextSorting.flatMap((sortingRule) =>
          isTokenTableSortColumn(sortingRule.id)
            ? [
                {
                  id: sortingRule.id,
                  desc: sortingRule.desc,
                },
              ]
            : []
        );

      return setSearchState({ tokenSorting: safeSorting });
    },
    [currentSearch.tokenSorting, setSearchState]
  );

  return {
    setMapSearch,
    setMapSorting,
    setTokenSearch,
    setTokenSorting,
    setTypes,
  };
}
