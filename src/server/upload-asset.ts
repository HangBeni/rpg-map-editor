import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import sharp from 'sharp';
import { ulid } from 'ulidx';

import { auth } from '@/auth';
import { db } from '@/db';
import { asset } from '@/db/schema';
import { formatS3Url, putObject, removeObject } from '@/storage/minio';
import { getI18n } from '@/utils/lingui/i18n.server';

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_DIMENSION = 4096;

/**
 * Bucket folders uploads may land in. Backgrounds stay in `assets/`,
 * tile textures go to their own `tiles/` folder.
 */
const UPLOAD_FOLDERS = ['assets', 'tiles'] as const;
type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Upload an image to object storage and record it as an `asset` row.
 *
 * The file travels as multipart FormData (never through the tRPC JSON
 * handler) and is streamed to RustFS with the MinIO client. The returned
 * asset id is what callers link to a map (e.g. `map.setBackground`).
 */
export const uploadAsset = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) {
      throw new Error('Expected FormData');
    }
    const file = data.get('file');
    if (!(file instanceof File)) {
      throw new Error('Missing file');
    }
    const rawFolder = data.get('folder');
    const folder: UploadFolder =
      typeof rawFolder === 'string' &&
      (UPLOAD_FOLDERS as readonly string[]).includes(rawFolder)
        ? (rawFolder as UploadFolder)
        : 'assets';
    return { file, folder };
  })
  .handler(async ({ data }) => {
    const request = getRequest();
    const i18n = getI18n(request);

    // Server functions are standalone endpoints: auth is enforced here,
    // not by any route guard.
    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      throw new Error(i18n.t(msg`You must be signed in to upload assets`));
    }

    const { file, folder } = data;
    const ext = IMAGE_TYPES[file.type];
    if (!ext) {
      throw new Error(
        i18n.t(msg`Only JPEG, PNG, and WebP images are supported`)
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new Error(i18n.t(msg`Image must be smaller than 8 MB`));
    }

    const body = Buffer.from(await file.arrayBuffer());
    let width: number | undefined;
    let height: number | undefined;
    try {
      const metadata = await sharp(body).metadata();
      width = metadata.width;
      height = metadata.height;
    } catch {
      throw new Error(i18n.t(msg`File is not a valid image`));
    }
    if (!width || !height || width > MAX_DIMENSION || height > MAX_DIMENSION) {
      throw new Error(
        i18n.t(msg`Image must be at most 4096 pixels wide and tall`)
      );
    }

    const id = ulid();
    const key = `${folder}/${id}.${ext}`;
    await putObject(key, body, file.type);

    const [created] = await db
      .insert(asset)
      .values({
        id,
        type: 'image',
        url: formatS3Url(key),
        mimeType: file.type,
        createdBy: session.user.id,
      })
      .returning({ id: asset.id });

    if (!created) {
      await removeObject(key).catch(() => undefined);
      throw new Error(i18n.t(msg`Failed to save the uploaded image`));
    }

    return { id: created.id, mimeType: file.type, ext };
  });
