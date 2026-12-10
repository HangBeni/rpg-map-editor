import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { auth } from '@/auth';
import { db } from '@/db';
import { asset } from '@/db/schema';
import { formatS3Url, getObject, getS3Key, putObject } from '@/storage/minio';
import { ASSET_UPLOAD_FOLDERS } from '@/utils/asset-category';
import { getI18n } from '@/utils/lingui/i18n.server';

import { removeStoredObject } from './asset-lifecycle';
import { imageManipulationSchema, manipulateImage } from './image-manipulation';

const inputSchema = imageManipulationSchema.extend({
  assetId: z.string().min(1),
});

/**
 * Create a separate image asset without changing the source. Results retain
 * recognized inventory folders; legacy sources fall back to `assets/`.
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
    const folder =
      Object.values(ASSET_UPLOAD_FOLDERS).find(({ prefix }) =>
        sourceKey.startsWith(prefix)
      )?.prefix ?? 'assets/';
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
      await removeStoredObject(key);
      throw new Error(i18n.t(msg`Failed to save the manipulated image`));
    }

    return { id: created.id };
  });
