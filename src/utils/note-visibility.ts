import type { MapRole, NoteVisibility } from '@/db/schemas/enums/validation';

interface NoteVisibilityInput {
  visibility: NoteVisibility;
  ownerId: string;
  visibilityRules: { userIds: string[] };
}

/**
 * Client-side mirror of the server-side visibility filter for live-query
 * re-filtering (defense in depth, and covers role changes mid-session).
 */
export function canSeeNote(
  note: NoteVisibilityInput,
  role: MapRole,
  userId: string
) {
  if (role === 'owner' || role === 'gm') return true;
  if (role === 'player') {
    if (note.visibility === 'players') return true;
    if (note.ownerId === userId) return true;
    return (
      note.visibility === 'custom' &&
      note.visibilityRules.userIds.includes(userId)
    );
  }
  return (
    note.visibility === 'custom' &&
    note.visibilityRules.userIds.includes(userId)
  );
}
