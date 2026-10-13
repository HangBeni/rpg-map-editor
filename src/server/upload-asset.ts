import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import sharp from 'sharp';
import { ulid } from 'ulidx';

import { auth } from '@/auth';
import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { asset } from '@/db/schema';
import { formatS3Url, putObject, removeObject } from '@/storage/minio';
import { getI18n } from '@/utils/lingui/i18n.server';

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const MAX_DIMENSION = 4096;

/**
 * Bucket folders uploads may land in. Backgrounds stay in `assets/`,
 * tile textures go to their own `tiles/` folder.
 */
const UPLOAD_FOLDERS = ['assets', 'tiles', 'gmHelpers'] as const;
type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const HELPER_AUDIO_TYPES: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/wave': 'wav',
  'audio/vnd.wave': 'wav',
};
const MAX_AUDIO_SIZE = 16 * 1024 * 1024;

/**
 * Upload an image or GM-helper audio file and record it as an `asset` row. The file
 * travels as multipart FormData (never through tRPC JSON) and is streamed to
 * RustFS; the returned asset id is what callers link to a map.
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
    const rawMapId = data.get('mapId');
    return {
      file,
      folder,
      mapId: typeof rawMapId === 'string' ? rawMapId : undefined,
    };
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

    const { file, folder, mapId } = data;
    if (!file.size) throw new Error(i18n.t(msg`Choose a non-empty file`));
    if (folder === 'gmHelpers') {
      if (!mapId) throw new Error('GM helper uploads need a map');
      const role = await getMapAccessRole(mapId, session.user.id);
      if (role !== 'owner' && role !== 'gm')
        throw new Error(
          i18n.t(msg`Only map owners and GMs can upload helper media`)
        );
    }
    const audioExt =
      folder === 'gmHelpers'
        ? (HELPER_AUDIO_TYPES[file.type] ??
          (!file.type
            ? /\.(mp3|wav)$/i.exec(file.name)?.[1]?.toLowerCase()
            : undefined))
        : undefined;
    const ext = audioExt ?? IMAGE_TYPES[file.type];
    if (!ext) {
      throw new Error(i18n.t(msg`This file type is not supported`));
    }
    if (audioExt && file.size > MAX_AUDIO_SIZE) {
      throw new Error(i18n.t(msg`Audio must be smaller than 16 MB`));
    }
    if (!audioExt && file.size > MAX_FILE_SIZE) {
      throw new Error(i18n.t(msg`Image must be smaller than 8 MB`));
    }

    const body = Buffer.from(await file.arrayBuffer());
    if (audioExt) {
      const isMp3 =
        (body[0] === 0x49 && body[1] === 0x44 && body[2] === 0x33) ||
        (body.length >= 2 && body[0] === 0xff && (body[1]! & 0xe0) === 0xe0);
      const isWav =
        body.toString('ascii', 0, 4) === 'RIFF' &&
        body.toString('ascii', 8, 12) === 'WAVE';
      if ((audioExt === 'mp3' && !isMp3) || (audioExt === 'wav' && !isWav))
        throw new Error(
          i18n.t(msg`Audio file contents do not match the file type`)
        );
    }
    if (!audioExt) {
      let width: number | undefined;
      let height: number | undefined;
      try {
        const metadata = await sharp(body).metadata();
        width = metadata.width;
        height = metadata.height;
      } catch {
        throw new Error(i18n.t(msg`File is not a valid image`));
      }
      if (
        !width ||
        !height ||
        width > MAX_DIMENSION ||
        height > MAX_DIMENSION
      ) {
        throw new Error(
          i18n.t(msg`Image must be at most 4096 pixels wide and tall`)
        );
      }
    }

    const id = ulid();
    const mimeType =
      audioExt === 'mp3'
        ? 'audio/mpeg'
        : audioExt === 'wav'
          ? 'audio/wav'
          : file.type;
    const key = `${folder === 'gmHelpers' ? 'gm-helpers' : folder}/${id}.${ext}`;
    await putObject(key, body, mimeType);

    try {
      const [created] = await db
        .insert(asset)
        .values({
          id,
          type: audioExt ? 'audio' : 'image',
          url: formatS3Url(key),
          mimeType,
          createdBy: session.user.id,
        })
        .returning({ id: asset.id });
      if (!created)
        throw new Error(i18n.t(msg`Failed to save the uploaded media`));
      return { id: created.id, mimeType, ext };
    } catch (error) {
      await removeObject(key).catch(() => undefined);
      throw error;
    }
  });
