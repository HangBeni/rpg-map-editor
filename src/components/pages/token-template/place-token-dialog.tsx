import { useLingui } from '@lingui/react/macro';
import { useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import { Check, MapPin } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useDebounce } from '@/hooks/use-debounce';
import { mapListInfiniteQueryConfig } from '@/utils/trpc';

export function PlaceTokenDialog({
  templateId,
  disabled,
}: {
  templateId?: string;
  disabled?: boolean;
}) {
  const { t } = useLingui();
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          type='button'
          variant='outline'
          disabled={!templateId || disabled}>
          <MapPin />
          {t`Place on map`}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Place on map`}</DialogTitle>
          <DialogDescription>{t`Create an independent token at the centre of a saved map.`}</DialogDescription>
        </DialogHeader>
        {open && templateId && (
          <MapPicker templateId={templateId} onPlaced={() => setOpen(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MapPicker({
  templateId,
  onPlaced,
}: {
  templateId: string;
  onPlaced: () => void;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [mapId, setMapId] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const maps = useInfiniteQuery(
    trpc.map.list.infiniteQueryOptions(
      { search: debouncedSearch, sorting: [], limit: 20 },
      mapListInfiniteQueryConfig
    )
  );
  const selectedMap = useQuery({
    ...trpc.map.getMapById.queryOptions({ id: mapId, includeChunks: false }),
    enabled: !!mapId,
    placeholderData: undefined,
  });
  const role = selectedMap.data?.accessRole;
  const canPlace = role === 'owner' || role === 'gm' || role === 'player';
  const placement = useMutation(trpc.token.create.mutationOptions());
  const place = async () => {
    const map = selectedMap.data;
    if (!map || !canPlace || placement.isPending) return;
    try {
      await placement.mutateAsync({
        mapId: map.id,
        templateId,
        posX: map.minX + Math.floor(map.width / 2),
        posY: map.minY + Math.floor(map.height / 2),
      });
      await queryClient.invalidateQueries({
        queryKey: trpc.map.list.pathKey(),
      });
      onPlaced();
      await navigate({ to: '/map/$id', params: { id: map.id } });
    } catch (error) {
      toast.error(t`Could not place token`, {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };
  return (
    <div className='grid min-w-0 gap-4'>
      <Input
        aria-label={t`Search maps`}
        placeholder={t`Search maps`}
        value={search}
        disabled={placement.isPending}
        onChange={(event) => {
          setSearch(event.target.value);
          setMapId('');
        }}
      />
      <div
        className='grid max-h-64 gap-1 overflow-y-auto'
        aria-busy={maps.isPending}>
        {maps.isPending ? (
          <p
            role='status'
            className='p-3 text-sm text-muted-foreground'>{t`Loading maps…`}</p>
        ) : maps.isError ? (
          <Button
            type='button'
            variant='outline'
            onClick={() => maps.refetch()}>{t`Retry loading maps`}</Button>
        ) : maps.data?.pages.flatMap((page) => page.data).length === 0 ? (
          <p className='p-3 text-sm text-muted-foreground'>{t`No maps found`}</p>
        ) : (
          maps.data?.pages
            .flatMap((page) => page.data)
            .map((map) => (
              <Button
                key={map.id}
                type='button'
                variant={mapId === map.id ? 'secondary' : 'ghost'}
                className='min-w-0 justify-between'
                disabled={placement.isPending}
                aria-pressed={mapId === map.id}
                onClick={() => {
                  if (mapId === map.id && selectedMap.isError) {
                    selectedMap.refetch();
                  } else {
                    setMapId(map.id);
                  }
                }}>
                <span className='truncate'>{map.name}</span>
                {mapId === map.id && <Check className='size-4 shrink-0' />}
              </Button>
            ))
        )}
        {maps.hasNextPage && (
          <Button
            type='button'
            variant='ghost'
            disabled={maps.isFetchingNextPage || placement.isPending}
            onClick={() => maps.fetchNextPage()}>{t`Load more`}</Button>
        )}
      </div>
      {mapId && selectedMap.isError && (
        <p
          role='alert'
          className='text-sm text-destructive'>{t`Could not load map. Select it again or choose another map.`}</p>
      )}
      {mapId && selectedMap.isSuccess && !canPlace && (
        <p
          role='status'
          className='text-sm text-muted-foreground'>{t`You need owner, GM, or player access to place a token here.`}</p>
      )}
      <Button
        type='button'
        onClick={place}
        disabled={!canPlace || selectedMap.isFetching || placement.isPending}
        loading={placement.isPending}>
        <MapPin />
        {t`Create token & open map`}
      </Button>
    </div>
  );
}
