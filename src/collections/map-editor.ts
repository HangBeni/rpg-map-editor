import { getMapNotesCollection } from './notes';
import { getMapTokenInstancesCollection } from './token-instances';
import { getTokenTemplatesCollection } from './token-templates';

export async function preloadMapEditorCollections(
  options: Parameters<typeof getMapNotesCollection>[0]
) {
  await Promise.all([
    getMapNotesCollection(options).preload(),
    getMapTokenInstancesCollection(options).preload(),
    getTokenTemplatesCollection(options).preload(),
  ]);
}
