/** Only the raster formats accepted by the image upload endpoints. */
export function isCompressibleImage(file: File) {
  return ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
}

async function isAnimatedImage(file: File): Promise<boolean> {
  if (file.type === 'image/webp') {
    const header = new DataView(await file.slice(0, 21).arrayBuffer());
    // The VP8X flags include animation in bit 1.
    return (
      header.byteLength >= 21 &&
      header.getUint32(12) === 0x56503858 &&
      !!(header.getUint8(20) & 0x02)
    );
  }
  if (file.type === 'image/png') {
    const bytes = new DataView(await file.arrayBuffer());
    // APNG declares acTL before the first IDAT chunk.
    for (let offset = 8; offset + 12 <= bytes.byteLength; ) {
      const type = bytes.getUint32(offset + 4);
      if (type === 0x6163544c) return true;
      if (type === 0x49444154) return false;
      offset += bytes.getUint32(offset) + 12;
    }
  }
  return false;
}

/**
 * Encode static images as WebP at 90% quality before upload. Preserve the
 * original when conversion is unsupported, fails, or does not reduce size.
 */
export async function compressImage(file: File): Promise<File> {
  if (!isCompressibleImage(file)) return file;

  let bitmap: ImageBitmap | undefined;
  try {
    if (await isAnimatedImage(file)) return file;
    bitmap = await createImageBitmap(file);
    // Leave oversized images to the existing server validation.
    if (bitmap.width > 4096 || bitmap.height > 4096) return file;
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0);

    const blob = await canvas.convertToBlob({
      type: 'image/webp',
      quality: 0.9,
    });
    if (blob.type !== 'image/webp' || !blob.size || blob.size >= file.size)
      return file;

    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.webp`, {
      type: 'image/webp',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
