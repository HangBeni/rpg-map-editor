import { useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';

import type {
  DashboardItemType,
  MapBrowsingSearch,
  TokenBrowsingSearch,
} from '@/utils/schemas/browsing';

export function useDashboardBrowserSearch() {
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

  const setMapSorting = useCallback(
    (value: MapBrowsingSearch['mapSorting']) =>
      setSearchState({ mapSorting: value }),
    [setSearchState]
  );

  const setTokenSorting = useCallback(
    (value: TokenBrowsingSearch['tokenSorting']) =>
      setSearchState({ tokenSorting: value }),
    [setSearchState]
  );

  return {
    setMapSearch,
    setMapSorting,
    setTokenSearch,
    setTokenSorting,
    setTypes,
  };
}
