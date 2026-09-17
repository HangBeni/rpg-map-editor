import type { MapRole, NoteVisibility } from '@/db/schemas/enums/validation';

/**
 * Electric shape predicates for the note table.
 * Params: $1 = map id, $2 = user id.
 *
 * Visibility is enforced server-side so unauthorized clients never receive the
 * rows. The "named in a private note" rule uses the denormalized
 * `visibility_user_ids text[]` column: Electric supports `= ANY` on arrays but
 * not JSONB, so this column (kept in sync with `visibility_rules.userIds` by
 * the tRPC router and backfilled in migration 0017) is the filterable source.
 *
 * - owner / gm: every note on the map (they can see all of it anyway).
 * - player: public, their own, and private notes that name them.
 * - viewer: only private notes that name them (public and `gm_only` excluded).
 *
 * `canSeeNote` re-applies the same rule client-side (from the JSONB) as
 * defense in depth and to cover a role change mid-session without a resync.
 */
export const noteVisibilitySqlPredicates = {
  owner: 'map_id = $1',
  gm: 'map_id = $1',
  player:
    "map_id = $1 AND (visibility::text = 'players' OR owner_id = $2 OR (visibility::text = 'custom' AND $2 = ANY(visibility_user_ids)))",
  viewer:
    "map_id = $1 AND visibility::text = 'custom' AND $2 = ANY(visibility_user_ids)",
} as const satisfies Record<MapRole, string>;

interface NoteVisibilityInput {
  visibility: NoteVisibility;
  ownerId: string;
  visibilityRules: { userIds: string[] };
}

/**
 * Client-side mirror of `noteVisibilitySqlPredicates` for live-query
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
