import { cleanupMapNotesCollectionsExcept } from './notes';
import { cleanupMapTokenInstancesCollectionsExcept } from './token-instances';
import { cleanupMapTokenTemplateReferencesCollectionsExcept } from './token-template-references';

/**
 * Destroy all cached map collections except the one being opened. Called on
 * route enter (keep the incoming map, drop the previous) and on route leave
 * (drop everything) so each map's query observers and rows are released as soon
 * as the editor stops showing it.
 */
export async function cleanupInactiveMapCollections(
  keep: { mapId: string; userId: string } | undefined
) {
  await cleanupMapNotesCollectionsExcept(keep);
  await cleanupMapTokenInstancesCollectionsExcept(keep);
  await cleanupMapTokenTemplateReferencesCollectionsExcept(keep);
}
