import type { MapRole, NoteVisibility } from '@/db/schemas/enums/validation';

interface NoteVisibilityInput {
  visibility: NoteVisibility;
  ownerId: string;
  visibilityRules: { userIds: string[] };
}

export const noteVisibilityByRole = {
  owner: { all: true, own: true, players: true },
  gm: { all: true, own: true, players: true },
  player: { all: false, own: true, players: true },
  viewer: { all: false, own: false, players: false },
} as const satisfies Record<
  MapRole,
  { all: boolean; own: boolean; players: boolean }
>;

/**
 * Client-side mirror of the server-side visibility filter for live-query
 * re-filtering (defense in depth, and covers role changes mid-session).
 */
export function canSeeNote(
  note: NoteVisibilityInput,
  role: MapRole,
  userId: string
) {
  const policy = noteVisibilityByRole[role];
  return (
    policy.all ||
    (policy.own && note.ownerId === userId) ||
    (policy.players && note.visibility === 'players') ||
    (note.visibility === 'custom' &&
      note.visibilityRules.userIds.includes(userId))
  );
}
