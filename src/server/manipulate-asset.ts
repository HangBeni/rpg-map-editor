import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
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

import { imageManipulationSchema, manipulateImage } from './image-manipulation';

const inputSchema = imageManipulationSchema.extend({
  assetId: z.string().min(1),
});

/**
 * Crop and/or rotate a stored image asset. The original is left untouched in
 * S3; the result is written under `<asset_id>_manipulation/` and recorded as
 * a new asset row so it shows up as its own item in the asset list.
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
    const output = await manipulateImage(
      original,
      Number(data.rotation),
      data.crop ?? null
    );

    const mimeType = source.mimeType ?? 'image/png';
    const ext =
      mimeType === 'image/jpeg'
        ? 'jpg'
        : mimeType === 'image/webp'
          ? 'webp'
          : 'png';

    const id = ulid();
    // Preserve the source's folder so the manipulated asset lands in the
    // same category (e.g. assets/tokens/ → token, not the ambiguous assets/).
    const folderMatch = sourceKey.match(
      /^(assets\/(?:tiles|tokens|backgrounds|models|audio|gmhelper)\/)/
    );
    const folder = folderMatch ? folderMatch[1] : 'assets/';
    const key = `${folder}${source.id}_manipulation/${id}.${ext}`;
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
