import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ulid } from 'ulidx';

import type { MapNotesCollection } from '@/collections/notes';
import type { MapTokenInstancesCollection } from '@/collections/token-instances';
import type { MapRole } from '@/db/schemas/enums/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type {
  PlacedToken,
  TokenEdit,
  TokenInstance,
} from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { useEditorHistory } from '@/utils/editor-history';
import type { ParsedCell } from '@/utils/editor-types';
import {
  isMapPlacementWithinBounds,
  MAP_BOUNDS_ERROR,
} from '@/utils/map-bounds';
import type { CellDropTarget, DragPoint, MapDragData } from '@/utils/map-dnd';
import { canActOnToken, getTokenGridSize } from '@/utils/token-instance';
import { createOptimisticTokenInstance } from '@/utils/token-placement';
import { getTokenGroupMove, selectTokenIds } from '@/utils/token-selection';

import { useMapNoteActions } from './use-map-note-actions';

export type MapEditorTokenDrop = {
  cell: CellDropTarget;
  dragData: MapDragData;
  kind: 'cell';
} | null;

export type { NoteComposerInput, NoteEditPatch } from './use-map-note-actions';

interface UseMapEditorActionsOptions {
  handleBoundsError: (error: unknown) => boolean;
  accessRole?: MapRole;
  mapBounds?: Pick<MapWithChunks, 'minX' | 'minY' | 'width' | 'height'>;
  mapKind?: 'saved' | 'play';
  canCreateNote: boolean;
  canEditToken: boolean;
  canPlaceToken: boolean;
  canWrite: boolean;
  mapId: string | undefined;
  notesCollection: MapNotesCollection | null;
  tokenInstancesCollection: MapTokenInstancesCollection | null;
  tokenTemplatesById: ReadonlyMap<string, TokenTemplateWithAsset>;
  tokens: PlacedToken[];
}

type PersistableTransaction = {
  when: (state: 'settled') => Promise<unknown>;
};

export function useMapEditorActions({
  handleBoundsError,
  accessRole,
  mapKind,
  mapBounds,
  canCreateNote,
  canEditToken,
  canPlaceToken,
  canWrite,
  mapId,
  notesCollection,
  tokenInstancesCollection,
  tokenTemplatesById,
  tokens,
}: UseMapEditorActionsOptions) {
  const { t } = useLingui();
  const { auth } = useRouteContext({
    from: '/_protected',
  });
  const userId = auth?.user.id;
  const canAct = useCallback(
    (tokenId: string, action: 'edit' | 'delete' = 'edit') => {
      const token = tokens.find((candidate) => candidate.id === tokenId);
      return (
        !!token && canActOnToken(mapKind, accessRole, token, userId, action)
      );
    },
    [mapKind, accessRole, tokens, userId]
  );
  const [selectedCell, setSelectedCell] = useState<ParsedCell | null>(null);
  const [selectedTokenIds, setSelectedTokenIds] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [editingTokenId, setEditingTokenId] = useState<string | null>(null);
  const [viewingTokenId, setViewingTokenId] = useState<string | null>(null);

  // Derive the active ids during render so a selection pointing at a token
  // that has been removed from the map clears itself without an effect.
  const tokenIds = new Set(tokens.map((token) => token.id));
  const activeSelectedTokenIds = useMemo(() => {
    const available = new Set(tokens.map((token) => token.id));
    return new Set([...selectedTokenIds].filter((id) => available.has(id)));
  }, [selectedTokenIds, tokens]);
  const activeSelectedTokenId = [...activeSelectedTokenIds].at(-1) ?? null;
  const activeEditingTokenId =
    editingTokenId && tokenIds.has(editingTokenId) ? editingTokenId : null;
  const activeViewingTokenId =
    viewingTokenId && tokenIds.has(viewingTokenId) ? viewingTokenId : null;

  const showActionError = useCallback(
    (error: unknown) => {
      if (handleBoundsError(error)) return;
      if (Error.isError(error)) {
        toast.error(t`Error during action`, { description: error.message });
      }
    },
    [t, handleBoundsError]
  );

  const assertTokenPosition = useCallback(
    (token: Pick<TokenInstance, 'posX' | 'posY' | 'metadata'>) => {
      if (
        mapKind === 'play' &&
        mapBounds &&
        !isMapPlacementWithinBounds(
          mapBounds,
          token.posX,
          token.posY,
          getTokenGridSize(token.metadata)
        )
      )
        throw new Error(MAP_BOUNDS_ERROR);
    },
    [mapKind, mapBounds]
  );

  const watchTransaction = useCallback(
    (transaction: PersistableTransaction) => {
      void transaction.when('settled').catch(showActionError);
    },
    [showActionError]
  );

  const { canRedo, canUndo, record, redo, undo } = useEditorHistory();

  const insertToken = useCallback(
    (token: TokenInstance) => {
      if (!tokenInstancesCollection) return;
      try {
        watchTransaction(tokenInstancesCollection.insert(token));
      } catch (error) {
        showActionError(error);
      }
    },
    [tokenInstancesCollection, watchTransaction, showActionError]
  );

  const deleteToken = useCallback(
    (tokenId: string) => {
      if (!tokenInstancesCollection) return;
      try {
        watchTransaction(tokenInstancesCollection.delete(tokenId));
      } catch (error) {
        showActionError(error);
      }
    },
    [tokenInstancesCollection, watchTransaction, showActionError]
  );

  const updateTokenFields = useCallback(
    (
      tokenId: string,
      patch: Partial<Omit<TokenInstance, 'id' | 'mapId' | 'version'>>
    ) => {
      if (!tokenInstancesCollection) return;
      try {
        const transaction = tokenInstancesCollection.update(
          tokenId,
          (draft) => {
            Object.assign(draft, patch);
            draft.modifiedBy = userId ?? draft.modifiedBy;
            draft.updatedAt = new Date();
          }
        );
        watchTransaction(transaction);
      } catch (error) {
        showActionError(error);
      }
    },
    [tokenInstancesCollection, watchTransaction, showActionError, userId]
  );

  const selectCell = useCallback((cell: ParsedCell | null) => {
    setEditingTokenId(null);
    setViewingTokenId(null);
    setSelectedTokenIds(new Set());
    setSelectedCell(cell);
  }, []);

  const selectTokens = useCallback((ids: string[], append = false) => {
    setEditingTokenId(null);
    setViewingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenIds((current) => selectTokenIds(current, ids, append));
  }, []);

  const selectToken = useCallback((tokenId: string, append = false) => {
    setEditingTokenId(null);
    setViewingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenIds((current) =>
      selectTokenIds(current, [tokenId], append, append)
    );
  }, []);

  const editToken = useCallback(
    (tokenId: string) => {
      if (!canEditToken || !canAct(tokenId)) return;

      setViewingTokenId(null);
      setSelectedCell(null);
      setSelectedTokenIds(new Set([tokenId]));
      setEditingTokenId(tokenId);
    },
    [canEditToken, canAct]
  );

  const closeTokenEditor = useCallback(() => setEditingTokenId(null), []);

  const viewToken = useCallback((tokenId: string) => {
    setEditingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenIds(new Set([tokenId]));
    setViewingTokenId(tokenId);
  }, []);

  const closeTokenViewer = useCallback(() => setViewingTokenId(null), []);

  const removeToken = useCallback(
    (tokenId: string) => {
      if (!canAct(tokenId, 'delete') || !tokenInstancesCollection) return;
      const token = tokens.find((candidate) => candidate.id === tokenId);

      try {
        const transaction = tokenInstancesCollection.delete(tokenId);
        watchTransaction(transaction);
        setSelectedTokenIds(
          (current) => new Set([...current].filter((id) => id !== tokenId))
        );
        setEditingTokenId((currentTokenId) =>
          currentTokenId === tokenId ? null : currentTokenId
        );
        setViewingTokenId((currentTokenId) =>
          currentTokenId === tokenId ? null : currentTokenId
        );
      } catch (error) {
        showActionError(error);
        return;
      }

      if (token) {
        record({
          id: tokenId,
          redo: () => deleteToken(tokenId),
          undo: () => insertToken(token),
        });
      }
    },
    [
      canAct,
      tokenInstancesCollection,
      tokens,
      watchTransaction,
      showActionError,
      record,
      deleteToken,
      insertToken,
    ]
  );

  const rotateToken = useCallback(
    (tokenId: string, rotation: number) => {
      if (!canEditToken || !canAct(tokenId) || !tokenInstancesCollection)
        return;
      const token = tokens.find((candidate) => candidate.id === tokenId);

      try {
        const transaction = tokenInstancesCollection.update(
          tokenId,
          (draft) => {
            draft.rotation = rotation;
            draft.modifiedBy = userId ?? draft.modifiedBy;
            draft.updatedAt = new Date();
          }
        );
        watchTransaction(transaction);
      } catch (error) {
        showActionError(error);
        return;
      }

      if (token) {
        record({
          id: tokenId,
          redo: () => updateTokenFields(tokenId, { rotation }),
          undo: () => updateTokenFields(tokenId, { rotation: token.rotation }),
        });
      }
    },
    [
      canEditToken,
      canAct,
      tokenInstancesCollection,
      tokens,
      watchTransaction,
      showActionError,
      record,
      updateTokenFields,
      userId,
    ]
  );

  const updateToken = useCallback(
    async (input: TokenEdit) => {
      const before = tokens.find((candidate) => candidate.id === input.id);
      try {
        if (!canEditToken || !canAct(input.id)) {
          throw new Error(t`Only map owners, GMs, and players can edit tokens`);
        }
        if (!tokenInstancesCollection) {
          throw new Error(t`Token collection is not available`);
        }

        const template = tokenTemplatesById.get(input.templateId);
        if (!template) {
          throw new Error(t`Token template not found`);
        }

        assertTokenPosition(input);
        const transaction = tokenInstancesCollection.update(
          input.id,
          (draft) => {
            draft.templateId = input.templateId;
            draft.nameOverride = input.nameOverride;
            draft.posX = input.posX;
            draft.posY = input.posY;
            draft.rotation = input.rotation;
            draft.visibility = input.visibility;
            if (input.ownerId !== undefined) draft.ownerId = input.ownerId;
            draft.metadata = input.metadata;
            draft.modifiedBy = userId ?? draft.modifiedBy;
            draft.updatedAt = new Date();
          }
        );
        await transaction.when('settled');
      } catch (error) {
        showActionError(error);
        throw error;
      }

      if (before) {
        record({
          id: input.id,
          redo: () =>
            updateTokenFields(input.id, {
              templateId: input.templateId,
              nameOverride: input.nameOverride,
              posX: input.posX,
              posY: input.posY,
              rotation: input.rotation,
              visibility: input.visibility,
              ...(input.ownerId !== undefined
                ? { ownerId: input.ownerId }
                : {}),
              metadata: input.metadata,
            }),
          undo: () =>
            updateTokenFields(input.id, {
              templateId: before.templateId,
              nameOverride: before.nameOverride,
              posX: before.posX,
              posY: before.posY,
              rotation: before.rotation,
              visibility: before.visibility,
              ...(input.ownerId !== undefined
                ? { ownerId: before.ownerId }
                : {}),
              metadata: before.metadata,
            }),
        });
      }
    },
    [
      tokens,
      canEditToken,
      canAct,
      tokenInstancesCollection,
      tokenTemplatesById,
      assertTokenPosition,
      userId,
      t,
      showActionError,
      record,
      updateTokenFields,
    ]
  );

  const placeToken = useCallback(
    (templateId: string, position: DragPoint) => {
      if (!canPlaceToken || !mapId || !tokenInstancesCollection) return false;

      try {
        const template = tokenTemplatesById.get(templateId);
        if (!template) {
          throw new Error(t`Token template not found`);
        }

        const instance = createOptimisticTokenInstance({
          id: ulid(),
          mapId,
          posX: position.x,
          posY: position.y,
          template,
          userId: userId ?? null,
        });
        assertTokenPosition(instance);
        const transaction = tokenInstancesCollection.insert(instance);
        watchTransaction(transaction);
        if (canWrite) {
          record({
            id: instance.id,
            redo: () => insertToken(instance),
            undo: () => deleteToken(instance.id),
          });
        }
        return true;
      } catch (error) {
        showActionError(error);
        return false;
      }
    },
    [
      canPlaceToken,
      mapId,
      tokenInstancesCollection,
      tokenTemplatesById,
      assertTokenPosition,
      userId,
      t,
      watchTransaction,
      canWrite,
      record,
      insertToken,
      deleteToken,
      showActionError,
    ]
  );

  const moveTokens = useCallback(
    async (positions: { id: string; posX: number; posY: number }[]) => {
      if (!tokenInstancesCollection || !canEditToken) return;
      try {
        if (positions.some(({ id }) => !canAct(id))) {
          throw new Error(t`You cannot move this token`);
        }
        for (const position of positions) {
          const token = tokenInstancesCollection.get(position.id);
          if (token) assertTokenPosition({ ...token, ...position });
        }
        const byId = new Map(
          positions.map((position) => [position.id, position])
        );
        const transaction = tokenInstancesCollection.update(
          [...byId.keys()],
          (drafts) => {
            for (const draft of drafts) {
              const position = byId.get(draft.id)!;
              draft.posX = position.posX;
              draft.posY = position.posY;
              draft.modifiedBy = userId ?? draft.modifiedBy;
              draft.updatedAt = new Date();
            }
          }
        );
        await transaction.when('settled');
      } catch (error) {
        showActionError(error);
        throw error;
      }
    },
    [
      tokenInstancesCollection,
      canEditToken,
      canAct,
      assertTokenPosition,
      userId,
      showActionError,
      t,
    ]
  );

  const applyTokenDrop = useCallback(
    async (drop: MapEditorTokenDrop) => {
      if (!mapId || !drop || !tokenInstancesCollection) return;
      const { cell, dragData } = drop;
      if (dragData.kind === 'token-template') {
        placeToken(dragData.templateId, cell);
        return;
      }
      if (!canEditToken || !canAct(dragData.tokenId)) return;
      const positions = getTokenGroupMove(
        tokens,
        activeSelectedTokenIds,
        dragData.tokenId,
        cell
      );
      if (!positions) {
        showActionError(
          new Error(t`The group would exceed the map coordinate limit`)
        );
        return;
      }
      if (!positions.length) return;
      const ids = new Set(positions.map(({ id }) => id));
      const before = tokens
        .filter((token) => ids.has(token.id))
        .map(({ id, posX, posY }) => ({ id, posX, posY }));
      try {
        await moveTokens(positions);
      } catch {
        // moveTokens already reports the failure; skip the history entry.
        return;
      }
      record({
        id: dragData.tokenId,
        redo: () => moveTokens(positions),
        undo: () => moveTokens(before),
      });
    },
    [
      mapId,
      tokenInstancesCollection,
      placeToken,
      canEditToken,
      canAct,
      tokens,
      activeSelectedTokenIds,
      moveTokens,
      record,
      showActionError,
      t,
    ]
  );

  const { createNote, updateNote, deleteNote } = useMapNoteActions({
    canCreateNote,
    mapId,
    notesCollection,
    userId,
    watchTransaction,
    showActionError,
  });

  return {
    applyTokenDrop,
    canRedo,
    canUndo,
    closeTokenEditor,
    closeTokenViewer,
    createNote,
    deleteNote,
    editingTokenId: activeEditingTokenId,
    editToken,
    placeToken,
    record,
    redo,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId: activeSelectedTokenId,
    selectedTokenIds: activeSelectedTokenIds,
    selectTokens,
    selectToken,
    undo,
    updateNote,
    updateToken,
    viewingTokenId: activeViewingTokenId,
    viewToken,
  };
}
