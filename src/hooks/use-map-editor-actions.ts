import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ulid } from 'ulidx';

import type { MapTokenInstancesCollection } from '@/collections/token-instances';
import type {
  PlacedToken,
  TokenEdit,
} from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import type { ParsedCell } from '@/utils/editor-types';
import type { CellDropTarget, DragPoint, MapDragData } from '@/utils/map-dnd';
import { createOptimisticPlacedToken } from '@/utils/token-placement';

export type MapEditorTokenDrop = {
  cell: CellDropTarget;
  dragData: MapDragData;
  kind: 'cell';
} | null;

interface UseMapEditorActionsOptions {
  canWrite: boolean;
  mapId: string | undefined;
  tokenInstancesCollection: MapTokenInstancesCollection | null;
  tokenTemplatesById: ReadonlyMap<string, TokenTemplateWithAsset>;
  tokens: PlacedToken[];
}

type PersistableTransaction = {
  isPersisted: { promise: Promise<unknown> };
};

export function useMapEditorActions({
  canWrite,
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
  const [editingTokenId, setEditingTokenId] = useState<string | null>(null);
  const [viewingTokenId, setViewingTokenId] = useState<string | null>(null);

  const showActionError = (error: unknown) => {
    if (error instanceof Error) {
      toast.error(t`Error during action`, { description: error.message });
    }
  };

  const watchTransaction = (transaction: PersistableTransaction) => {
    void transaction.isPersisted.promise.catch(showActionError);
  };

  useEffect(() => {
    const tokenIds = new Set(tokens.map((token) => token.id));

    if (selectedTokenId && !tokenIds.has(selectedTokenId)) {
      setSelectedTokenId(null);
    }
    if (editingTokenId && !tokenIds.has(editingTokenId)) {
      setEditingTokenId(null);
    }
    if (viewingTokenId && !tokenIds.has(viewingTokenId)) {
      setViewingTokenId(null);
    }
  }, [editingTokenId, selectedTokenId, tokens, viewingTokenId]);

  const selectCell = (cell: ParsedCell | null) => {
    setEditingTokenId(null);
    setViewingTokenId(null);
    setSelectedTokenId(null);
    setSelectedCell(cell);
  };

  const selectToken = (tokenId: string) => {
    setEditingTokenId(null);
    setViewingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenId(tokenId);
  };

  const editToken = (tokenId: string) => {
    if (!canWrite) return;

    setViewingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenId(tokenId);
    setEditingTokenId(tokenId);
  };

  const closeTokenEditor = () => setEditingTokenId(null);

  const viewToken = (tokenId: string) => {
    setEditingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenId(tokenId);
    setViewingTokenId(tokenId);
  };

  const closeTokenViewer = () => setViewingTokenId(null);

  const removeToken = (tokenId: string) => {
    if (!canWrite || !tokenInstancesCollection) return;

    try {
      const transaction = tokenInstancesCollection.delete(tokenId);
      watchTransaction(transaction);
      setSelectedTokenId((currentTokenId) =>
        currentTokenId === tokenId ? null : currentTokenId
      );
      setEditingTokenId((currentTokenId) =>
        currentTokenId === tokenId ? null : currentTokenId
      );
      setViewingTokenId((currentTokenId) =>
        currentTokenId === tokenId ? null : currentTokenId
      );
    } catch (error) {
      showActionError(error);
    }
  };

  const rotateToken = (tokenId: string, rotation: number) => {
    if (!canWrite || !tokenInstancesCollection) return;

    try {
      const transaction = tokenInstancesCollection.update(tokenId, (draft) => {
        draft.rotation = rotation;
        draft.modifiedBy = auth?.user.id ?? draft.modifiedBy;
        draft.updatedAt = new Date();
      });
      watchTransaction(transaction);
    } catch (error) {
      showActionError(error);
    }
  };

  const updateToken = async (input: TokenEdit) => {
    try {
      if (!canWrite) {
        throw new Error(t`Only map owners and GMs can edit tokens`);
      }
      if (!tokenInstancesCollection) {
        throw new Error(t`Token collection is not available`);
      }

      const template = tokenTemplatesById.get(input.templateId);
      if (!template) {
        throw new Error(t`Token template not found`);
      }

      const transaction = tokenInstancesCollection.update(input.id, (draft) => {
        draft.templateId = input.templateId;
        draft.template = {
          id: template.id,
          name: template.name,
          description: template.description,
          metadata: template.metadata,
          iconAsset: template.iconAsset,
        };
        draft.nameOverride = input.nameOverride;
        draft.posX = input.posX;
        draft.posY = input.posY;
        draft.rotation = input.rotation;
        draft.visibility = input.visibility;
        draft.metadata = input.metadata;
        draft.modifiedBy = auth?.user.id ?? draft.modifiedBy;
        draft.updatedAt = new Date();
      });
      await transaction.isPersisted.promise;
    } catch (error) {
      showActionError(error);
      throw error;
    }
  };

  const placeToken = (templateId: string, position: DragPoint) => {
    if (!canWrite || !mapId || !tokenInstancesCollection) return false;

    try {
      const template = tokenTemplatesById.get(templateId);
      if (!template) {
        throw new Error(t`Token template not found`);
      }

      const transaction = tokenInstancesCollection.insert(
        createOptimisticPlacedToken({
          id: ulid(),
          mapId,
          posX: position.x,
          posY: position.y,
          template,
          userId: auth?.user.id ?? null,
        })
      );
      watchTransaction(transaction);
      return true;
    } catch (error) {
      showActionError(error);
      return false;
    }
  };

  const applyTokenDrop = (drop: MapEditorTokenDrop) => {
    if (!canWrite || !mapId || !drop || !tokenInstancesCollection) return;
    const { cell, dragData } = drop;

    try {
      if (dragData.kind === 'token-template') {
        placeToken(dragData.templateId, cell);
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
    closeTokenEditor,
    closeTokenViewer,
    editingTokenId,
    editToken,
    placeToken,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectToken,
    updateToken,
    viewingTokenId,
    viewToken,
  };
}
