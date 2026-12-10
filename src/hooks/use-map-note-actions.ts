import { useCallback } from 'react';
import { ulid } from 'ulidx';

import type { MapNotesCollection } from '@/collections/notes';
import type { NoteVisibility } from '@/db/schemas/enums/validation';
import type { NoteVisibilityRules } from '@/db/schemas/note/validation';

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

export function useMapNoteActions({
  canCreateNote,
  mapId,
  notesCollection,
  userId,
  watchTransaction,
  showActionError,
}: {
  canCreateNote: boolean;
  mapId: string | undefined;
  notesCollection: MapNotesCollection | null;
  userId: string | undefined;
  watchTransaction: (transaction: {
    when: (state: 'settled') => Promise<unknown>;
  }) => void;
  showActionError: (error: unknown) => void;
}) {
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

  return { createNote, updateNote, deleteNote };
}
