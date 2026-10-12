import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { subscribeCollection } from '@/collections/utils/subscribe';
import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { DragPoint } from '@/utils/map-dnd';
import { RefetchChannel } from '@/utils/refetch-channels';

const EMPTY_NOTES: GmHelperNote[] = [];

export function useMapGmHelpers(
  map: MapWithChunks | undefined,
  enabled: boolean
) {
  const { t } = useLingui();
  const { trpc, trpcClient, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [placement, setPlacement] = useState<'new' | GmHelperNote | null>(null);
  const [dialog, setDialog] = useState<{
    note: GmHelperNote | null;
    position: DragPoint | null;
  } | null>(null);
  const query = useQuery({
    ...trpc.gmHelperNote.listForMap.queryOptions({ mapId: map?.id ?? '' }),
    enabled: !!map && enabled,
    retry: false,
  });
  const { mutateAsync: moveNote, isPending: moving } = useMutation(
    trpc.gmHelperNote.update.mutationOptions()
  );
  const mapId = map?.id;
  useEffect(() => {
    if (!mapId || !enabled) return;
    const subscription = subscribeCollection(
      trpcClient,
      mapId,
      RefetchChannel.mapGmHelpers(mapId),
      () => {
        void queryClient.invalidateQueries(
          trpc.gmHelperNote.listForMap.queryOptions({ mapId })
        );
      }
    );
    return () => subscription.unsubscribe();
  }, [mapId, enabled, trpc, trpcClient, queryClient]);

  useEffect(() => {
    if (!placement) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPlacement(null);
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, [placement]);

  const place = useCallback(
    async (position: DragPoint) => {
      if (!map || !enabled || !placement || moving) return;
      if (
        position.x < map.minX ||
        position.y < map.minY ||
        position.x >= map.minX + map.width ||
        position.y >= map.minY + map.height
      ) {
        toast.error(t`Choose a cell inside the map boundary.`);
        return;
      }
      if (placement === 'new') {
        setDialog({ note: null, position });
        setPlacement(null);
        return;
      }
      try {
        await moveNote({
          id: placement.id,
          expectedRevision: placement.revision,
          data: { posX: position.x, posY: position.y },
        });
        toast.success(t`GM note moved`);
      } catch (error) {
        toast.error(t`Could not move GM note`, {
          description: error instanceof Error ? error.message : undefined,
        });
      } finally {
        setPlacement(null);
        await queryClient.invalidateQueries(
          trpc.gmHelperNote.listForMap.queryOptions({ mapId: map.id })
        );
      }
    },
    [map, enabled, placement, moving, moveNote, queryClient, trpc, t]
  );
  const open = useCallback((note: GmHelperNote) => {
    setPlacement(null);
    setDialog({ note, position: null });
  }, []);
  const move = useCallback((note: GmHelperNote) => {
    setDialog(null);
    setPlacement(note);
  }, []);
  const close = useCallback(() => setDialog(null), []);
  const cancel = useCallback(() => setPlacement(null), []);
  const toggle = useCallback(
    () => setPlacement((current) => (current ? null : 'new')),
    []
  );

  return {
    notes:
      enabled && !query.isError ? (query.data ?? EMPTY_NOTES) : EMPTY_NOTES,
    error: enabled && query.isError,
    retry: query.refetch,
    dialog,
    placing: !!placement,
    movingName: placement && placement !== 'new' ? placement.name : null,
    pending: moving,
    place,
    cancel,
    toggle,
    open,
    close,
    move,
  };
}
