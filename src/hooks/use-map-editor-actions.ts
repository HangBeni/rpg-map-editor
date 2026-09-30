import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { ulid } from 'ulidx';

import type { MapNotesCollection } from '@/collections/notes';
import type { MapTokenInstancesCollection } from '@/collections/token-instances';
import type { MapRole, NoteVisibility } from '@/db/schemas/enums/validation';
import type { NoteVisibilityRules } from '@/db/schemas/note/validation';
import type {
  PlacedToken,
  TokenEdit,
  TokenInstance,
} from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { useEditorHistory } from '@/utils/editor-history';
import type { ParsedCell } from '@/utils/editor-types';
import type { CellDropTarget, DragPoint, MapDragData } from '@/utils/map-dnd';
import { canActOnToken } from '@/utils/token-instance';
import { createOptimisticTokenInstance } from '@/utils/token-placement';

export type MapEditorTokenDrop = {
  cell: CellDropTarget;
  dragData: MapDragData;
  kind: 'cell';
} | null;

export interface NoteComposerInput {
  visibility: NoteVisibility;
  visibilityRules: NoteVisibilityRules;
  text: string;
  posX: number;
  posY: number;
}

export interface NoteEditPatch {
  visibility?: NoteVisibility;
  visibilityRules?: NoteVisibilityRules;
  text?: string;
}

interface UseMapEditorActionsOptions {
  accessRole?: MapRole;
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
  isPersisted: { promise: Promise<unknown> };
};

export function useMapEditorActions({
  accessRole,
  mapKind,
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
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [editingTokenId, setEditingTokenId] = useState<string | null>(null);
  const [viewingTokenId, setViewingTokenId] = useState<string | null>(null);

  // Derive the active ids during render so a selection pointing at a token
  // that has been removed from the map clears itself without an effect.
  const tokenIds = new Set(tokens.map((token) => token.id));
  const activeSelectedTokenId =
    selectedTokenId && tokenIds.has(selectedTokenId) ? selectedTokenId : null;
  const activeEditingTokenId =
    editingTokenId && tokenIds.has(editingTokenId) ? editingTokenId : null;
  const activeViewingTokenId =
    viewingTokenId && tokenIds.has(viewingTokenId) ? viewingTokenId : null;

  const showActionError = useCallback(
    (error: unknown) => {
      if (error instanceof Error) {
        toast.error(t`Error during action`, { description: error.message });
      }
    },
    [t]
  );

  const watchTransaction = useCallback(
    (transaction: PersistableTransaction) => {
      void transaction.isPersisted.promise.catch(showActionError);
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
    setSelectedTokenId(null);
    setSelectedCell(cell);
  }, []);

  const selectToken = useCallback((tokenId: string) => {
    setEditingTokenId(null);
    setViewingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenId(tokenId);
  }, []);

  const editToken = useCallback(
    (tokenId: string) => {
      if (!canEditToken || !canAct(tokenId)) return;

      setViewingTokenId(null);
      setSelectedCell(null);
      setSelectedTokenId(tokenId);
      setEditingTokenId(tokenId);
    },
    [canEditToken, canAct]
  );

  const closeTokenEditor = useCallback(() => setEditingTokenId(null), []);

  const viewToken = useCallback((tokenId: string) => {
    setEditingTokenId(null);
    setSelectedCell(null);
    setSelectedTokenId(tokenId);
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

        const transaction = tokenInstancesCollection.update(
          input.id,
          (draft) => {
            draft.templateId = input.templateId;
            draft.nameOverride = input.nameOverride;
            draft.posX = input.posX;
            draft.posY = input.posY;
            draft.rotation = input.rotation;
            draft.visibility = input.visibility;
            draft.metadata = input.metadata;
            draft.modifiedBy = userId ?? draft.modifiedBy;
            draft.updatedAt = new Date();
          }
        );
        await transaction.isPersisted.promise;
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

  const applyTokenDrop = useCallback(
    (drop: MapEditorTokenDrop) => {
      if (!mapId || !drop || !tokenInstancesCollection) return;
      const { cell, dragData } = drop;
      if (dragData.kind === 'token-template') {
        placeToken(dragData.templateId, cell);
        return;
      }

      if (!canEditToken || !canAct(dragData.tokenId)) return;

      if (dragData.x === cell.x && dragData.y === cell.y) return;

      const before = tokens.find(
        (candidate) => candidate.id === dragData.tokenId
      );

      try {
        const transaction = tokenInstancesCollection.update(
          dragData.tokenId,
          (draft) => {
            draft.posX = cell.x;
            draft.posY = cell.y;
            draft.modifiedBy = userId ?? draft.modifiedBy;
            draft.updatedAt = new Date();
          }
        );
        watchTransaction(transaction);
      } catch (error) {
        showActionError(error);
        return;
      }

      if (before) {
        record({
          id: dragData.tokenId,
          redo: () =>
            updateTokenFields(dragData.tokenId, {
              posX: cell.x,
              posY: cell.y,
            }),
          undo: () =>
            updateTokenFields(dragData.tokenId, {
              posX: before.posX,
              posY: before.posY,
            }),
        });
      }
    },
    [
      mapId,
      tokenInstancesCollection,
      placeToken,
      canEditToken,
      canAct,
      tokens,
      userId,
      watchTransaction,
      showActionError,
      record,
      updateTokenFields,
    ]
  );

  const createNote = useCallback(
    (input: NoteComposerInput) => {
      if (!canCreateNote || !mapId || !notesCollection) return;

      try {
        const now = new Date();
        const transaction = notesCollection.insert({
          id: ulid(),
          mapId,
          ownerId: userId ?? '',
          visibility: input.visibility,
          visibilityRules: input.visibilityRules,
          content: { text: input.text },
          posX: input.posX,
          posY: input.posY,
          createdAt: now,
          updatedAt: now,
        });
        watchTransaction(transaction);
      } catch (error) {
        showActionError(error);
      }
    },
    [
      canCreateNote,
      mapId,
      notesCollection,
      userId,
      watchTransaction,
      showActionError,
    ]
  );

  const updateNote = useCallback(
    (noteId: string, patch: NoteEditPatch) => {
      if (!notesCollection) return;

      try {
        const transaction = notesCollection.update(noteId, (draft) => {
          if (patch.visibility !== undefined) {
            draft.visibility = patch.visibility;
          }
          if (patch.visibilityRules !== undefined) {
            draft.visibilityRules = patch.visibilityRules;
          }
          if (patch.text !== undefined) {
            draft.content = { text: patch.text };
          }
          draft.updatedAt = new Date();
        });
        watchTransaction(transaction);
      } catch (error) {
        showActionError(error);
      }
    },
    [notesCollection, watchTransaction, showActionError]
  );

  const deleteNote = useCallback(
    (noteId: string) => {
      if (!notesCollection) return;

      try {
        const transaction = notesCollection.delete(noteId);
        watchTransaction(transaction);
      } catch (error) {
        showActionError(error);
      }
    },
    [notesCollection, watchTransaction, showActionError]
  );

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
    selectToken,
    undo,
    updateNote,
    updateToken,
    viewingTokenId: activeViewingTokenId,
    viewToken,
  };
}
