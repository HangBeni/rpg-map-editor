import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { MAP_BOUNDS_ERROR } from '@/utils/map-bounds';
import type { DragPoint } from '@/utils/map-dnd';

const EMPTY_NOTES: GmHelperNote[] = [];

export function useMapGmHelpers(
  map: MapWithChunks | undefined,
  enabled: boolean,
  handleBoundsError: (error: unknown) => boolean
) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [placement, setPlacement] = useState<'new' | GmHelperNote | null>(null);
  const [dialog, setDialog] = useState<{
    note: GmHelperNote | null;
    position: DragPoint | null;
  } | null>(null);
  const query = useQuery(
    trpc.gmHelperNote.listForMap.queryOptions(
      { mapId: map?.id ?? '' },
      {
        enabled: !!map && enabled,
        retry: false,
      }
    )
  );
  const { mutateAsync: moveNote, isPending: moving } = useMutation(
    trpc.gmHelperNote.update.mutationOptions()
  );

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
        if (map.kind === 'play') handleBoundsError(new Error(MAP_BOUNDS_ERROR));
        else toast.error(t`Choose a cell inside the map boundary.`);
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
        if (!handleBoundsError(error))
          toast.error(t`Could not move GM note`, {
            description: Error.isError(error) ? error.message : undefined,
          });
      } finally {
        setPlacement(null);
        await queryClient.invalidateQueries(
          trpc.gmHelperNote.listForMap.queryOptions({ mapId: map.id })
        );
      }
    },
    [
      map,
      enabled,
      placement,
      moving,
      moveNote,
      queryClient,
      trpc,
      t,
      handleBoundsError,
    ]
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
