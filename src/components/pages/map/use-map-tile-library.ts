import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { Dispatch, SetStateAction } from 'react';
import { useCallback } from 'react';
import { toast } from 'sonner';

import type {
  TileDefinition,
  TileDefinitionInsert,
} from '@/db/schemas/tile-definition/validation';
import { uploadAsset } from '@/server/upload-asset';
import type { EditorTool } from '@/utils/editor-types';
import { compressImage } from '@/utils/image-upload';

export function useMapTileLibrary({
  canWrite,
  setActiveTileId,
  setPendingTokenTemplateId,
  setTool,
}: {
  canWrite: boolean;
  setActiveTileId: Dispatch<SetStateAction<string | null>>;
  setPendingTokenTemplateId: Dispatch<SetStateAction<string | null>>;
  setTool: Dispatch<SetStateAction<EditorTool>>;
}) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({ from: '/_protected' });
  const { mutateAsync: createTileDefinition } = useMutation(
    trpc.tileDefinition.create.mutationOptions()
  );
  const { mutateAsync: updateTileDefinition } = useMutation(
    trpc.tileDefinition.update.mutationOptions()
  );
  const { mutateAsync: deleteTileDefinition } = useMutation(
    trpc.tileDefinition.delete.mutationOptions()
  );

  const showTileError = useCallback(
    (error: unknown) => {
      toast.error(t`Error during action`, {
        description: error instanceof Error ? error.message : undefined,
      });
    },
    [t]
  );
  const invalidateTileLibrary = useCallback(async () => {
    await queryClient.invalidateQueries({
      queryKey: trpc.tileDefinition.list.pathKey(),
    });
  }, [queryClient, trpc.tileDefinition.list]);
  const handleCreateTile = useCallback(
    async (tile: TileDefinitionInsert) => {
      try {
        const created = await createTileDefinition(tile);
        queryClient.setQueryData<TileDefinition[]>(
          trpc.tileDefinition.list.queryKey(),
          (current) => [...(current ?? []), created]
        );
        await invalidateTileLibrary();
        return created;
      } catch (error) {
        showTileError(error);
        throw error;
      }
    },
    [
      createTileDefinition,
      invalidateTileLibrary,
      queryClient,
      showTileError,
      trpc.tileDefinition.list,
    ]
  );
  const handleUpdateTile = useCallback(
    async (tile: TileDefinitionInsert & { id: string }) => {
      try {
        const updated = await updateTileDefinition(tile);
        queryClient.setQueryData<TileDefinition[]>(
          trpc.tileDefinition.list.queryKey(),
          (current) =>
            (current ?? []).map((item) =>
              item.id === updated.id ? updated : item
            )
        );
        await invalidateTileLibrary();
        return updated;
      } catch (error) {
        showTileError(error);
        throw error;
      }
    },
    [
      updateTileDefinition,
      invalidateTileLibrary,
      queryClient,
      showTileError,
      trpc.tileDefinition.list,
    ]
  );
  const handleDeleteTile = useCallback(
    async (id: string) => {
      try {
        await deleteTileDefinition({ id });
        queryClient.setQueryData<TileDefinition[]>(
          trpc.tileDefinition.list.queryKey(),
          (current) => (current ?? []).filter((item) => item.id !== id)
        );
        setActiveTileId((current) => (current === id ? null : current));
        await invalidateTileLibrary();
      } catch (error) {
        showTileError(error);
        throw error;
      }
    },
    [
      deleteTileDefinition,
      invalidateTileLibrary,
      queryClient,
      setActiveTileId,
      showTileError,
      trpc.tileDefinition.list,
    ]
  );
  const handleUploadTileAsset = useCallback(async (file: File) => {
    const formData = new FormData();
    formData.append('file', await compressImage(file));
    formData.append('folder', 'tiles');
    return uploadAsset({ data: formData });
  }, []);
  const handleSelectTile = useCallback(
    (tile: TileDefinition | null) => {
      if (tile && !canWrite) {
        toast.error(t`Only map owners and GMs can paint tiles`);
        return;
      }
      setActiveTileId(tile?.id ?? null);
      setTool(tile ? 'brush' : 'select');
      if (tile) setPendingTokenTemplateId(null);
    },
    [canWrite, setActiveTileId, setPendingTokenTemplateId, setTool, t]
  );

  return {
    handleCreateTile,
    handleDeleteTile,
    handleSelectTile,
    handleUpdateTile,
    handleUploadTileAsset,
    invalidateTileLibrary,
    showTileError,
  };
}
