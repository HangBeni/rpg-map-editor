import type { Dispatch, SetStateAction } from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import type { ParsedCell } from '@/utils/editor-types';

type EditorActions = ReturnType<typeof useMapEditorActions>;

export function useMapEditorNotesPanel({
  canCreateNote,
  canWrite,
  cells,
  map,
  notes,
  selectedCell,
  selectedTokenIds,
  setFocusRequest,
  tokens,
  canEditPlacedToken,
  userId,
  actions,
}: {
  canCreateNote: boolean;
  canWrite: boolean;
  cells: ParsedCell[];
  map: MapWithChunks | undefined;
  notes: Note[];
  selectedCell: ParsedCell | null;
  selectedTokenIds: ReadonlySet<string>;
  setFocusRequest: Dispatch<
    SetStateAction<{ nonce: number; x: number; y: number } | null>
  >;
  userId: string | undefined;
  tokens: PlacedToken[];
  canEditPlacedToken: (token: PlacedToken) => boolean;
  actions: Pick<
    EditorActions,
    'createNote' | 'deleteNote' | 'selectCell' | 'selectToken' | 'updateNote'
  >;
}) {
  const onFocusNote = (note: Pick<Note, 'posX' | 'posY'>) => {
    const cell = cells.find(
      (candidate) => candidate.x === note.posX && candidate.y === note.posY
    );
    actions.selectCell(
      cell ?? {
        key: `${note.posX}:${note.posY}`,
        x: note.posX,
        y: note.posY,
        layer: '',
        label: '',
        category: '',
        color: '',
      }
    );
    setFocusRequest({ nonce: Date.now(), x: note.posX, y: note.posY });
  };

  const onFocusToken = (token: PlacedToken, append = false) => {
    actions.selectToken(token.id, append);
    if (append) return;
    setFocusRequest({ nonce: Date.now(), x: token.posX, y: token.posY });
  };

  return {
    canCreateNote,
    canManageNotes: canWrite,
    map,
    notes,
    onCreateNote: actions.createNote,
    onDeleteNote: actions.deleteNote,
    onFocusNote,
    onFocusToken,
    onUpdateNote: actions.updateNote,
    selectedCell,
    selectedTokenIds,
    tokens,
    canEditPlacedToken,
    userId,
  };
}
