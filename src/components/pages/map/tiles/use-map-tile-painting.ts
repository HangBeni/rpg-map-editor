import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback } from 'react';
import { ulid } from 'ulidx';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { TileStrokeChange } from '@/db/schemas/tile-definition/validation';
import type { useMapEditorActions } from '@/hooks/use-map-editor-actions';

export function useMapTilePainting({
  map,
  record,
  showTileError,
  handleBoundsError,
}: {
  map?: MapWithChunks;
  record: ReturnType<typeof useMapEditorActions>['record'];
  showTileError: (error: unknown) => void;
  handleBoundsError: (error: unknown) => boolean;
}) {
  const { queryClient, trpc } = useRouteContext({ from: '/_protected' });
  const { mutateAsync: paintTiles } = useMutation(
    trpc.map.paintTiles.mutationOptions()
  );
  const applyTileChanges = useCallback(
    async (changes: TileStrokeChange[]) => {
      if (!map) return { changed: [], expandsBounds: false };
      let result: Awaited<ReturnType<typeof paintTiles>>;
      try {
        result = await paintTiles({ mapId: map.id, changes });
      } catch (error) {
        if (!handleBoundsError(error)) showTileError(error);
        await queryClient
          .invalidateQueries({ queryKey: trpc.map.getChunks.pathKey() })
          .catch(() => undefined);
        throw error;
      }

      await queryClient
        .invalidateQueries({ queryKey: trpc.map.getChunks.pathKey() })
        .catch(() => undefined);
      if (result.expandsBounds)
        await queryClient
          .invalidateQueries({ queryKey: trpc.map.getMapById.pathKey() })
          .catch(() => undefined);
      return result;
    },
    [
      map,
      paintTiles,
      queryClient,
      showTileError,
      handleBoundsError,
      trpc.map.getChunks,
      trpc.map.getMapById,
    ]
  );
  return useCallback(
    async (changes: TileStrokeChange[]) => {
      const result = await applyTileChanges(changes);
      if (!result.changed.length) return;
      const committed = result.changed;
      record({
        id: ulid(),
        undo: async () => {
          await applyTileChanges(
            committed.map(({ x, y, before, after }) => ({
              x,
              y,
              expected: after,
              next: before,
            }))
          );
        },
        redo: async () => {
          await applyTileChanges(
            committed.map(({ x, y, before, after }) => ({
              x,
              y,
              expected: before,
              next: after,
            }))
          );
        },
      });
    },
    [applyTileChanges, record]
  );
}
