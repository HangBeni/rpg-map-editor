import { uploadAsset } from '@/server/upload-asset';
import { compressImage } from '@/utils/image-upload';

/** Reuse uploads after a failed save; the dialog owns cleanup until saved. */
export async function uploadGmHelperMedia(
  file: File,
  mapId: string,
  staged: Map<File, string>
) {
  const existing = staged.get(file);
  if (existing) return existing;
  const data = new FormData();
  data.set('file', await compressImage(file));
  data.set('folder', 'gmHelpers');
  data.set('mapId', mapId);
  const uploaded = await uploadAsset({ data });
  staged.set(file, uploaded.id);
  return uploaded.id;
}
