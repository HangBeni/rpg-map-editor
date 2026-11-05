import { getS3Key } from '@/storage/minio';

export type AssetCategory =
  | 'tile'
  | 'token'
  | 'background'
  | 'model'
  | 'audio'
  | 'gmHelper';

/**
 * Derive the inventory category(ies) an asset belongs to from its storage key.
 * New uploads land in per-category folders under `assets/`; legacy keys keep
 * resolving via the dual-prefix mapping so nothing breaks. A bare `assets/`
 * key is ambiguous (tokens and backgrounds both used it) so it maps to both.
 */
export function getAssetCategory(url: string): AssetCategory[] {
  const key = getS3Key(url) ?? '';
  if (key.startsWith('assets/tiles/')) return ['tile'];
  if (key.startsWith('assets/tokens/')) return ['token'];
  if (key.startsWith('assets/backgrounds/')) return ['background'];
  if (key.startsWith('assets/models/')) return ['model'];
  if (key.startsWith('assets/audio/')) return ['audio'];
  if (key.startsWith('assets/gmhelper/')) return ['gmHelper'];
  // Legacy prefixes (pre-restructure keys that were never re-keyed).
  if (key.startsWith('tiles/')) return ['tile'];
  if (key.startsWith('models/')) return ['model'];
  if (key.startsWith('gm-helpers/')) return ['gmHelper'];
  if (key.startsWith('assets/')) return ['token', 'background'];
  return [];
}
