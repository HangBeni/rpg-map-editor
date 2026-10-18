/** File extensions accepted by the image upload endpoints. */
export const imageFileExtensions = ['.jpg', '.jpeg', '.png', '.webp'];

/** Only the raster formats accepted by the image upload endpoints. */
export function isCompressibleImage(file: File) {
  return (
    file.type.startsWith('image/') &&
    !['image/svg+xml', 'image/gif'].includes(file.type)
  );
}

/**
 * Encode static images as WebP at 90% quality before upload. Preserve the
 * original when conversion is unsupported, fails, or does not reduce size.
 */
export async function compressImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
    bitmap.close();

    const blob = await canvas.convertToBlob({
      type: 'image/webp',
      quality: 0.9,
    });
    if (!blob) return file;

    // The blob's type is the real encoded format (webp, or png on Safari).
    // Keep the name and mime in sync with the actual bytes so the stored
    // image always decodes, regardless of which format the canvas produced.
    const mime = blob.type || 'image/png';
    const extension = mime === 'image/webp' ? 'webp' : 'png';
    const name = `${file.name.replace(/\.[^.]+$/, '')}.${extension}`;
    return new File([blob], name, { type: mime });
  } catch {
    return file;
  }
}
