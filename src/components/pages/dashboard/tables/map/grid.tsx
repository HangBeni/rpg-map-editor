import { useLingui } from '@lingui/react/macro';
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
} from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { Grid2X2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { SectionGrid } from '@/components/pages/dashboard/section-grid';
import { Switch } from '@/components/ui/switch';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebounce } from '@/hooks/use-debounce';
import { useDebouncedUrlSearch } from '@/hooks/use-debounced-url-search';
import { bomFiltersSchema, type BomFilters } from '@/utils/schemas/bom-search';
import {
  MAP_FETCH_SIZE,
  type ItemVisibility,
  type MapTableSortColumn,
} from '@/utils/schemas/browsing';
import { mapListInfiniteQueryConfig } from '@/utils/trpc';

import { BomCard, type BomSearchResult } from './bom-card';
import { BomFilterPanel } from './bom-filters';
import { MapCard } from './card';
import { MapGridSkeleton } from './skeleton';

type MapSorting = { id: MapTableSortColumn; desc: boolean }[];

const sortToSorting: Record<string, MapSorting> = {
  name: [{ id: 'name', desc: false }],
  oldest: [{ id: 'createdAt', desc: false }],
  recent: [{ id: 'updatedAt', desc: true }],
};

export default function MapGrid() {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected/dashboard',
  });
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const { mutateAsync: deleteMap, isPending: deleting } = useMutation(
    trpc.map.delete.mutationOptions({
      onSuccess: async () => {
        await Promise.all(
          [trpc.map.list.pathKey(), trpc.billOfMaterials.search.pathKey()].map(
            (queryKey) => queryClient.invalidateQueries({ queryKey })
          )
        );
        toast.success(t`Map deleted`);
      },
    })
  );
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMap({ id: deleteTarget });
      setDeleteTarget(null);
    } catch (error) {
      toast.error(t`Could not delete map`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    }
  };
  const { mapSearch } = useSearch({ from: '/_protected/dashboard' });
  const { setMapSearch } = useDashboardBrowserSearch();
  const [localSearch, setLocalSearch] = useDebouncedUrlSearch(
    mapSearch,
    setMapSearch
  );
  const [visibility, setVisibility] = useState<ItemVisibility>('all');
  const [sort, setSort] = useState('recent');
  const queryInput = useMemo(
    () => ({
      search: mapSearch,
      sorting: sortToSorting[sort] ?? sortToSorting.recent,
      visibility,
      limit: MAP_FETCH_SIZE,
    }),
    [mapSearch, sort, visibility]
  );

  const [bomView, setBomView] = useState(false);
  const [filters, setFilters] = useState<BomFilters>({
    mode: 'partial',
    includeModelMaps: true,
    parts: [],
  });
  const debounced = useDebounce(filters, 250);
  const valid = bomFiltersSchema.safeParse(filters).success;
  const ready = bomFiltersSchema.safeParse(debounced).success;
  const query = useInfiniteQuery(
    trpc.map.list.infiniteQueryOptions(queryInput, {
      ...mapListInfiniteQueryConfig,
      enabled: !bomView,
    })
  );
  const bomQuery = useInfiniteQuery(
    trpc.billOfMaterials.search.infiniteQueryOptions(
      { ...queryInput, filters: debounced },
      {
        enabled: bomView && ready && valid,
        placeholderData: keepPreviousData,
        initialCursor: 0,
        getNextPageParam: (page) => page.nextCursor,
      }
    )
  );
  const renderBomCard = useCallback(
    (map: BomSearchResult) => (
      <BomCard key={map.id} map={map} onDelete={setDeleteTarget} />
    ),
    []
  );
  const gridProps = {
    emptyDescription: t`Create a map or change filters`,
    emptyTitle: t`No maps found`,
    endMessage: t`No more loadable maps`,
    icon: Grid2X2,
    onSearchChange: setLocalSearch,
    onSortChange: setSort,
    onVisibilityChange: setVisibility,
    renderSkeleton: () => <MapGridSkeleton />,
    searchAriaLabel: t`Search maps`,
    searchPlaceholder: t`Search by name or ID`,
    searchValue: localSearch,
    sortOptions: [
      { value: 'recent', label: t`Recent` },
      { value: 'name', label: t`Name` },
      { value: 'oldest', label: t`Oldest` },
    ],
    sortValue: sort,
    title: t`Maps`,
    visibility,
    extraFilterCount: Number(bomView),
    extraFilters: (
      <label className='flex min-h-10 cursor-pointer items-center gap-2 text-sm font-medium'>
        <Switch
          checked={bomView}
          onCheckedChange={setBomView}
          aria-label={t`BOM view`}
        />
        {t`BOM`}
      </label>
    ),
  };
  return (
    <>
      {bomView ? (
        <SectionGrid
          {...gridProps}
          emptyDescription={t`Adjust the building blocks or visibility to find a match.`}
          sortOptions={
            filters.parts.length
              ? [{ value: 'compatibility', label: t`Compatibility` }]
              : gridProps.sortOptions
          }
          sortValue={filters.parts.length ? 'compatibility' : sort}
          onSortChange={(value) => {
            if (!filters.parts.length) setSort(value);
          }}
          query={
            valid && ready
              ? bomQuery
              : {
                  ...bomQuery,
                  data: undefined,
                  isPending: false,
                  isError: false,
                }
          }
          filterPanel={
            <BomFilterPanel
              filters={filters}
              onChange={setFilters}
              valid={valid}
            />
          }
          renderCard={renderBomCard}
        />
      ) : (
        <SectionGrid
          {...gridProps}
          query={query}
          renderCard={(map) => (
            <MapCard
              key={map.id}
              map={map}
              onDelete={() => setDeleteTarget(map.id)}
            />
          )}
        />
      )}
      <BlockerDialog
        open={!!deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onProceed={confirmDelete}
        title={t`Delete map`}
        description={t`Deleting this map permanently deletes all placed tokens, GM notes, and other map content. This cannot be undone. Session copies are kept.`}
        confirmLabel={t`Delete map`}
        destructive
        pending={deleting}
      />
    </>
  );
}
