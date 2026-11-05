// @ts-nocheck
// RC version mismatch between @tanstack/db and @tanstack/query-db-collection
import { eq, useLiveQuery } from '@tanstack/react-db';
import { useRouteContext } from '@tanstack/react-router';
import { useMemo } from 'react';

import {
  getMapNotesCollection,
  type MapNotesCollection,
} from '@/collections/notes';
import type { MapRole } from '@/db/schemas/enums/validation';
import type { Note } from '@/db/schemas/note/validation';
import { canSeeNote } from '@/utils/note-visibility';

interface UseMapNotesOptions {
  mapId: string | undefined;
  accessRole: MapRole | undefined;
}

export function useMapNotes({ mapId, accessRole }: UseMapNotesOptions): {
  notes: Note[];
  notesByPosition: ReadonlyMap<string, Note[]>;
  notesCollection: MapNotesCollection | null;
} {
  const { auth, trpcClient, queryClient, dbClient } = useRouteContext({
    from: '/_protected',
  });
  const userId = auth?.user.id;

  const notesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getMapNotesCollection({
      mapId,
      trpcClient,
      queryClient,
      dbClient,
      userId,
    });
  }, [mapId, trpcClient, queryClient, dbClient, userId]);

  const liveNotes = useLiveQuery({
    query: (query) => {
      if (!notesCollection || !mapId) return null;

      return query
        .from({ note: notesCollection })
        .where(({ note }) => eq(note.mapId, mapId));
    },
  });

  const notes = useMemo(() => {
    if (!accessRole || !userId) return [];

    return (liveNotes.data ?? [])
      .filter((note) => canSeeNote(note, accessRole, userId))
      .sort(
        (first, second) =>
          first.createdAt.getTime() - second.createdAt.getTime() ||
          first.id.localeCompare(second.id)
      );
  }, [accessRole, liveNotes.data, userId]);

  const notesByPosition = useMemo(() => {
    const byPosition = new Map<string, Note[]>();

    for (const note of notes) {
      const key = `${note.posX}:${note.posY}`;
      const positionNotes = byPosition.get(key);
      if (positionNotes) {
        positionNotes.push(note);
      } else {
        byPosition.set(key, [note]);
      }
    }

    return byPosition;
  }, [notes]);

  return { notes, notesByPosition, notesCollection };
}
