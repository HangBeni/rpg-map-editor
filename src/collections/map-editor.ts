import { cleanupMapNotesCollectionsExcept } from './notes';
import { cleanupMapTokenInstancesCollectionsExcept } from './token-instances';
import { cleanupMapTokenTemplateReferencesCollectionsExcept } from './token-template-references';
import { cleanupTokenTemplatesCollectionsExcept } from './token-templates';

/**
 * Destroy all cached map collections except the one for the map being
 * opened.
 *
 * Called on route enter (keep the incoming map, drop the previous one) and
 * on route leave (drop everything) so each map's SSE listeners and
 * in-memory rows are released as soon as the editor is no longer showing it.
 *
 * @param keep The user+map whose map-scoped collections stay alive, or
 *        undefined to drop all of them.
 * @param userId The user whose token templates collection stays alive, or
 *        undefined to drop it.
 */
export function cleanupInactiveMapCollections(
  keep: { mapId: string; userId: string } | undefined,
  userId?: string
) {
  cleanupMapNotesCollectionsExcept(keep);
  cleanupMapTokenInstancesCollectionsExcept(keep);
  cleanupMapTokenTemplateReferencesCollectionsExcept(keep);
  cleanupTokenTemplatesCollectionsExcept(userId);
}
