import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { auth } from '@/auth';
import { db } from '@/db';
import { asset } from '@/db/schema';
import {
  formatS3Url,
  getObject,
  getS3Key,
  putObject,
  removeObject,
} from '@/storage/minio';
import { getI18n } from '@/utils/lingui/i18n.server';

const inputSchema = z.object({
  assetId: z.string().min(1),
  rotation: z.enum(['0', '90', '180', '270']),
  crop: z
    .object({
      left: z.number().int().min(0),
      top: z.number().int().min(0),
      width: z.number().int().min(1),
      height: z.number().int().min(1),
    })
    .optional(),
});

/**
 * Crop and/or rotate a stored image asset.
 *
 * The original object is left untouched in S3. The result is written under
 * the `<asset_id>_manipulation/` folder and recorded as a new asset row so
 * it shows up as its own item in the asset list.
 */
export const manipulateAsset = createServerFn({ method: 'POST' })
  .validator((data) => inputSchema.parse(data))
  .handler(async ({ data }) => {
    const request = getRequest();
    const i18n = getI18n(request);

    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      throw new Error(i18n.t(msg`You must be signed in to manipulate assets`));
    }

    const [source] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, data.assetId))
      .limit(1);
    if (
      !source ||
      source.type !== 'image' ||
      source.createdBy !== session.user.id
    ) {
      throw new Error(i18n.t(msg`Asset not found`));
    }
    const sourceKey = getS3Key(source.url);
    if (!sourceKey) {
      throw new Error(i18n.t(msg`This asset is not stored in object storage`));
    }

    const original = await getObject(sourceKey);
    const rotation = Number(data.rotation);

    let pipeline = sharp(original).rotate(rotation);
    if (data.crop) {
      // metadata() ignores the pending rotate, so derive the rotated
      // frame from the raw buffer's dimensions.
      const meta = await sharp(original).metadata();
      const [width, height] =
        rotation % 180 !== 0
          ? [meta.height ?? 0, meta.width ?? 0]
          : [meta.width ?? 0, meta.height ?? 0];
      const left = Math.max(0, Math.min(data.crop.left, width - 1));
      const top = Math.max(0, Math.min(data.crop.top, height - 1));
      const cropWidth = Math.max(1, Math.min(data.crop.width, width - left));
      const cropHeight = Math.max(1, Math.min(data.crop.height, height - top));
      pipeline = pipeline.extract({
        left,
        top,
        width: cropWidth,
        height: cropHeight,
      });
    }

    const mimeType = source.mimeType ?? 'image/png';
    const ext =
      mimeType === 'image/jpeg'
        ? 'jpg'
        : mimeType === 'image/webp'
          ? 'webp'
          : 'png';
    const output = await pipeline.toBuffer();

    const id = ulid();
    const key = `assets/${source.id}_manipulation/${id}.${ext}`;
    await putObject(key, output, mimeType);

    const [created] = await db
      .insert(asset)
      .values({
        id,
        type: 'image',
        url: formatS3Url(key),
        mimeType,
        createdBy: session.user.id,
      })
      .returning({ id: asset.id });

    if (!created) {
      await removeObject(key).catch(() => undefined);
      throw new Error(i18n.t(msg`Failed to save the manipulated image`));
    }

    return { id: created.id };
  });
