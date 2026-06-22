import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ulid } from 'ulidx';

import type { MapTokenInstancesCollection } from '@/collections/token-instances';
import { createOptimisticPlacedToken } from '@/collections/token-templates';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import type { ParsedCell } from '@/utils/editor-types';
import type { CellDropTarget, MapDragData } from '@/utils/map-dnd';

export type MapEditorTokenDrop = {
  cell: CellDropTarget;
  dragData: MapDragData;
  kind: 'cell';
} | null;

interface UseMapEditorActionsOptions {
  mapId: string | undefined;
  tokenInstancesCollection: MapTokenInstancesCollection | null;
  tokenTemplatesById: ReadonlyMap<string, TokenTemplateWithAsset>;
  tokens: PlacedToken[];
}

type PersistableTransaction = {
  isPersisted: { promise: Promise<unknown> };
};

export function useMapEditorActions({
  mapId,
  tokenInstancesCollection,
  tokenTemplatesById,
  tokens,
}: UseMapEditorActionsOptions) {
  const { t } = useLingui();
  const { auth } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const [selectedCell, setSelectedCell] = useState<ParsedCell | null>(null);
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);

  const showActionError = (error: unknown) => {
    if (error instanceof Error) {
      toast.error(t`Error during action`, { description: error.message });
    }
  };

  const watchTransaction = (transaction: PersistableTransaction) => {
    void transaction.isPersisted.promise.catch(showActionError);
  };

  useEffect(() => {
    if (!selectedTokenId) return;
    if (tokens.some((token) => token.id === selectedTokenId)) return;

    setSelectedTokenId(null);
  }, [selectedTokenId, tokens]);

  const selectCell = (cell: ParsedCell | null) => {
    setSelectedTokenId(null);
    setSelectedCell(cell);
  };

  const selectToken = (tokenId: string) => {
    setSelectedCell(null);
    setSelectedTokenId(tokenId);
  };

  const removeToken = (tokenId: string) => {
    if (!tokenInstancesCollection) return;

    try {
      const transaction = tokenInstancesCollection.delete(tokenId);
      watchTransaction(transaction);
      setSelectedTokenId((currentTokenId) =>
        currentTokenId === tokenId ? null : currentTokenId
      );
    } catch (error) {
      showActionError(error);
    }
  };

  const applyTokenDrop = (drop: MapEditorTokenDrop) => {
    if (!mapId || !drop || !tokenInstancesCollection) return;
    const { cell, dragData } = drop;

    try {
      if (dragData.kind === 'token-template') {
        const template = tokenTemplatesById.get(dragData.templateId);
        if (!template) {
          throw new Error(t`Token template not found`);
        }

        const transaction = tokenInstancesCollection.insert(
          createOptimisticPlacedToken({
            id: ulid(),
            mapId,
            posX: cell.x,
            posY: cell.y,
            template,
            userId: auth?.user.id ?? null,
          })
        );
        watchTransaction(transaction);
        return;
      }

      if (dragData.x === cell.x && dragData.y === cell.y) return;

      const transaction = tokenInstancesCollection.update(
        dragData.tokenId,
        (draft) => {
          draft.posX = cell.x;
          draft.posY = cell.y;
          draft.modifiedBy = auth?.user.id ?? draft.modifiedBy;
          draft.updatedAt = new Date();
        }
      );
      watchTransaction(transaction);
    } catch (error) {
      showActionError(error);
    }
  };

  return {
    applyTokenDrop,
    removeToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectToken,
  };
}
