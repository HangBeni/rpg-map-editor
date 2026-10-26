import sharp from 'sharp';
import { z } from 'zod';

export const cropPixelsSchema = z.object({
  left: z.number().int().min(0),
  top: z.number().int().min(0),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
});
export type CropPixels = z.infer<typeof cropPixelsSchema>;

export const imageManipulationSchema = z.object({
  rotation: z.enum(['0', '90', '180', '270']),
  crop: cropPixelsSchema.optional(),
});

/**
 * Rotate and optionally crop an image buffer. The crop rectangle is in
 * pixels of the rotated frame; `metadata()` ignores the pending rotate, so
 * the rotated dimensions are derived from the raw buffer.
 */
export async function manipulateImage(
  source: Buffer,
  rotation: number,
  crop: CropPixels | null
): Promise<Buffer> {
  let pipeline = sharp(source).rotate(rotation);
  if (crop) {
    const meta = await sharp(source).metadata();
    const [width, height] =
      rotation % 180 !== 0
        ? [meta.height ?? 0, meta.width ?? 0]
        : [meta.width ?? 0, meta.height ?? 0];
    const left = Math.max(0, Math.min(crop.left, width - 1));
    const top = Math.max(0, Math.min(crop.top, height - 1));
    const cropWidth = Math.max(1, Math.min(crop.width, width - left));
    const cropHeight = Math.max(1, Math.min(crop.height, height - top));
    pipeline = pipeline.extract({
      left,
      top,
      width: cropWidth,
      height: cropHeight,
    });
  }
  return pipeline.toBuffer();
}
