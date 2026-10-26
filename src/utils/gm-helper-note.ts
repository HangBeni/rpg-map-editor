import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';

export function getGmHelperNoteFormDefaults(note: GmHelperNote | null = null) {
  return {
    name: note?.name ?? '',
    description: note?.description ?? '',
    kind: note?.kind ?? ('text' as GmHelperNote['kind']),
    textBody: note?.textBody ?? '',
    altText: note?.altText ?? '',
    assetId: note?.assetId ?? null,
    imageAssetIds: note?.imageAssetIds ?? [],
    files: null as File[] | null,
  };
}
