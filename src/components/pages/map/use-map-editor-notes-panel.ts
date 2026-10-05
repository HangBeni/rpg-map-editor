import type { Dispatch, SetStateAction } from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import type { ParsedCell } from '@/utils/editor-types';

type EditorActions = ReturnType<typeof useMapEditorActions>;

export function useMapEditorNotesPanel({
  canCreateNote,
  canWrite,
  cells,
  map,
  notes,
  playMode,
  selectedCell,
  setFocusRequest,
  userId,
  actions,
}: {
  canCreateNote: boolean;
  canWrite: boolean;
  cells: ParsedCell[];
  map: MapWithChunks | undefined;
  notes: Note[];
  playMode: boolean;
  selectedCell: ParsedCell | null;
  setFocusRequest: Dispatch<
    SetStateAction<{ nonce: number; x: number; y: number } | null>
  >;
  userId: string | undefined;
  actions: Pick<
    EditorActions,
    'createNote' | 'deleteNote' | 'selectCell' | 'updateNote'
  >;
}) {
  const onFocusNote = (note: Note) => {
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

  return {
    canCreateNote,
    canManageNotes: !playMode && canWrite,
    map,
    notes,
    onCreateNote: actions.createNote,
    onDeleteNote: actions.deleteNote,
    onFocusNote,
    onUpdateNote: actions.updateNote,
    selectedCell,
    userId,
  };
}
