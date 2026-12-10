import { getS3Key } from '@/storage/object-key';

export const ASSET_UPLOAD_FOLDERS = {
  tiles: { prefix: 'assets/tiles/', category: 'tile' },
  tokens: { prefix: 'assets/tokens/', category: 'token' },
  backgrounds: { prefix: 'assets/backgrounds/', category: 'background' },
  models: { prefix: 'assets/models/', category: 'model' },
  audio: { prefix: 'assets/audio/', category: 'audio' },
  gmHelpers: { prefix: 'assets/gmhelper/', category: 'gmHelper' },
} as const;

export type UploadFolder = keyof typeof ASSET_UPLOAD_FOLDERS;
export type AssetCategory =
  (typeof ASSET_UPLOAD_FOLDERS)[UploadFolder]['category'];

/**
 * Classify a stored S3 URI, including legacy keys that have not been moved.
 * Bare `assets/` keys predate separate token/background folders and match both.
 */
export function getAssetCategory(url: string): AssetCategory[] {
  const key = getS3Key(url) ?? '';
  const folder = Object.values(ASSET_UPLOAD_FOLDERS).find(({ prefix }) =>
    key.startsWith(prefix)
  );
  if (folder) return [folder.category];
  if (key.startsWith('tiles/')) return ['tile'];
  if (key.startsWith('models/')) return ['model'];
  if (key.startsWith('gm-helpers/')) return ['gmHelper'];
  if (key.startsWith('assets/')) return ['token', 'background'];
  return [];
}
