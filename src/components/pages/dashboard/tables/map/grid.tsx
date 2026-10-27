import { t } from '@lingui/core/macro';
import { useInfiniteQuery, useMutation } from '@tanstack/react-query';
import { useRouteContext, useSearch } from '@tanstack/react-router';
import { Grid2X2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { SectionGrid } from '@/components/pages/dashboard/section-grid';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { MapListItem } from '@/db/schemas/map/validation';
import { useDashboardBrowserSearch } from '@/hooks/use-dashboard-browser-search';
import { useDebouncedUrlSearch } from '@/hooks/use-debounced-url-search';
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
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected/dashboard',
  });
  const [deleteTarget, setDeleteTarget] = useState<MapListItem | null>(null);
  const { mutateAsync: deleteMap, isPending: deleting } = useMutation(
    trpc.map.delete.mutationOptions()
  );
  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteMap({ id: deleteTarget.id });
      setDeleteTarget(null);
      await queryClient.invalidateQueries({
        queryKey: trpc.map.list.queryKey(),
      });
      toast.success(t`Map deleted`);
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

  const query = useInfiniteQuery(
    trpc.map.list.infiniteQueryOptions(queryInput, mapListInfiniteQueryConfig)
  );

  const count = query.data?.pages.at(-1)?.meta.totalRowCount ?? 0;

  return (
    <>
      <SectionGrid
        count={count}
        emptyDescription={t`Create a map or change filters`}
        emptyTitle={t`No maps found`}
        endMessage={t`No more loadable maps`}
        icon={Grid2X2}
        onSearchChange={setLocalSearch}
        onSortChange={setSort}
        onVisibilityChange={setVisibility}
        query={query}
        renderCard={(map) => (
          <MapCard
            key={map.id}
            map={map}
            onDelete={() => setDeleteTarget(map)}
          />
        )}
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
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open && !deleting) setDeleteTarget(null);
        }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t`Delete map`}</DialogTitle>
            <DialogDescription>{t`Deleting this map permanently deletes all placed tokens, GM notes, and other map content. This cannot be undone. Session copies are kept.`}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type='button'
              variant='secondary'
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}>{t`Cancel`}</Button>
            <Button
              type='button'
              variant='destructive'
              disabled={deleting}
              onClick={() => void confirmDelete()}>{t`Delete map`}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
