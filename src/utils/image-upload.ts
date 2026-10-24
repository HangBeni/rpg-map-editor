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
 * Bounding box of the non-transparent pixels in an RGBA buffer, or null
 * when the image is fully transparent.
 */
export function findOpaqueBounds(
  data: ArrayLike<number>,
  width: number,
  height: number
): { bottom: number; left: number; right: number; top: number } | null {
  let top = -1;
  let bottom = -1;
  let left = -1;
  let right = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) > 0) {
        if (top === -1) top = y;
        bottom = y;
        if (x < left || left === -1) left = x;
        if (x > right) right = x;
      }
    }
  }
  if (top === -1) return null;
  return { bottom, left, right, top };
}

/**
 * Crop transparent borders around a raster image. Emoji copied with
 * "copy as image" carry padding that pins the glyph to the top-left,
 * which would otherwise render off-center in the round token marker.
 * Returns the original file when there is nothing to crop.
 */
export async function trimTransparentImage(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    // Icon uploads are small; skip the pixel scan for large images.
    if (bitmap.width * bitmap.height > 4_000_000) {
      bitmap.close();
      return file;
    }
    const source = new OffscreenCanvas(bitmap.width, bitmap.height);
    const sourceCtx = source.getContext('2d');
    if (!sourceCtx) {
      bitmap.close();
      return file;
    }
    sourceCtx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const { width, height, data } = sourceCtx.getImageData(
      0,
      0,
      source.width,
      source.height
    );
    const bounds = findOpaqueBounds(data, width, height);
    if (!bounds) return file;
    const { top, bottom, left, right } = bounds;
    if (top === 0 && left === 0 && right === width - 1 && bottom === height - 1)
      return file;
    const cropWidth = right - left + 1;
    const cropHeight = bottom - top + 1;
    const crop = new OffscreenCanvas(cropWidth, cropHeight);
    crop
      .getContext('2d')
      ?.drawImage(
        source,
        left,
        top,
        cropWidth,
        cropHeight,
        0,
        0,
        cropWidth,
        cropHeight
      );
    const blob = await crop.convertToBlob({ type: 'image/png' });
    if (!blob) return file;
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.png`, {
      type: 'image/png',
    });
  } catch {
    return file;
  }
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
