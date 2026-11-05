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
 * Bucket folders uploads may land in. Each maps to a per-category folder under
 * `assets/` so the inventory can derive an asset's category from its key.
 * Legacy keys (bare `assets/`, `tiles/`, `models/`, `gm-helpers/`) are never
 * re-keyed; they keep resolving via getAssetCategory's dual-prefix mapping.
 */
const UPLOAD_FOLDERS = [
  'tiles',
  'tokens',
  'backgrounds',
  'models',
  'audio',
  'gmHelpers',
] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

const FOLDER_KEYS: Record<UploadFolder, string> = {
  tiles: 'assets/tiles',
  tokens: 'assets/tokens',
  backgrounds: 'assets/backgrounds',
  models: 'assets/models',
  audio: 'assets/audio',
  gmHelpers: 'assets/gmhelper',
};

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
const MODEL_TYPES: Record<string, string> = {
  'model/gltf-binary': 'glb',
  'model/stl': 'stl',
};
const MAX_AUDIO_SIZE = 16 * 1024 * 1024;
const MAX_TEXT_SIZE = 50 * 1024;

/**
 * Upload an image, audio (MP3/WAV), a 3D model (GLB/STL), or a text note
 * (MD/TXT, GM helpers only) and record it as an `asset` row. The file travels
 * as multipart FormData (never through tRPC JSON) and is streamed to RustFS;
 * the returned asset id is what callers link to a map. Model bounding boxes
 * are measured client-side and passed as `width`/`depth`/`height` so placed
 * pieces auto-fit to one map cell.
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
        : 'backgrounds';
    const rawMapId = data.get('mapId');
    const rawName = data.get('name');
    const parseDim = (value: FormDataEntryValue | null) => {
      if (typeof value !== 'string' || !value) return undefined;
      const n = Number(value);
      // Bounding boxes are model units; reject absurd values that would break
      // auto-fit and 3D/STL export.
      return Number.isFinite(n) && n > 0 && n <= 10000 ? n : undefined;
    };
    return {
      file,
      folder,
      mapId: typeof rawMapId === 'string' ? rawMapId : undefined,
      name:
        typeof rawName === 'string' && rawName.trim()
          ? rawName.trim().slice(0, 120)
          : undefined,
      width: parseDim(data.get('width')),
      depth: parseDim(data.get('depth')),
      height: parseDim(data.get('height')),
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

    const { file, folder, mapId, name, width, depth, height } = data;
    if (!file.size) throw new Error(i18n.t(msg`Choose a non-empty file`));
    // A map is optional: uploads from a map keep their map tag and need GM
    // access; uploads from the settings inventory are ungrouped.
    if (folder === 'gmHelpers' && mapId) {
      const role = await getMapAccessRole(mapId, session.user.id);
      if (role !== 'owner' && role !== 'gm')
        throw new Error(
          i18n.t(msg`Only map owners and GMs can upload helper media`)
        );
    }
    const audioExt =
      folder === 'gmHelpers' || folder === 'audio'
        ? (HELPER_AUDIO_TYPES[file.type] ??
          (!file.type
            ? /\.(mp3|wav)$/i.exec(file.name)?.[1]?.toLowerCase()
            : undefined))
        : undefined;
    const modelExt =
      folder === 'models'
        ? (MODEL_TYPES[file.type] ??
          (!file.type
            ? /\.(glb|stl)$/i.exec(file.name)?.[1]?.toLowerCase()
            : undefined))
        : undefined;
    const textExt =
      folder === 'gmHelpers'
        ? file.type === 'text/markdown'
          ? 'md'
          : file.type === 'text/plain'
            ? 'txt'
            : /\.(md|txt)$/i.exec(file.name)?.[1]?.toLowerCase()
        : undefined;
    const ext = audioExt ?? modelExt ?? textExt ?? IMAGE_TYPES[file.type];
    if (!ext) {
      throw new Error(i18n.t(msg`This file type is not supported`));
    }
    if (audioExt && file.size > MAX_AUDIO_SIZE) {
      throw new Error(i18n.t(msg`Audio must be smaller than 16 MB`));
    }
    if (textExt && file.size > MAX_TEXT_SIZE) {
      throw new Error(i18n.t(msg`Text must be smaller than 50 KB`));
    }
    // shortcut: no model size cap yet; add a 25 MB limit once upload behavior is settled.
    if (!audioExt && !modelExt && !textExt && file.size > MAX_FILE_SIZE) {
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
    if (modelExt) {
      // GLB header: magic "glTF" at bytes 0-3, then version and length.
      const isGlb = body.toString('ascii', 0, 4) === 'glTF';
      const isStl =
        body.toString('ascii', 0, 5) === 'solid' ||
        (body.length >= 84 && (body.length - 84) % 50 === 0);
      if ((modelExt === 'glb' && !isGlb) || (modelExt === 'stl' && !isStl))
        throw new Error(
          i18n.t(msg`Model file contents do not match the file type`)
        );
    }
    if (!audioExt && !modelExt && !textExt) {
      let imgWidth: number | undefined;
      let imgHeight: number | undefined;
      try {
        const metadata = await sharp(body).metadata();
        imgWidth = metadata.width;
        imgHeight = metadata.height;
      } catch {
        throw new Error(i18n.t(msg`File is not a valid image`));
      }
      if (
        !imgWidth ||
        !imgHeight ||
        imgWidth > MAX_DIMENSION ||
        imgHeight > MAX_DIMENSION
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
          : modelExt === 'glb'
            ? 'model/gltf-binary'
            : modelExt === 'stl'
              ? 'model/stl'
              : textExt === 'md'
                ? 'text/markdown'
                : textExt === 'txt'
                  ? 'text/plain'
                  : file.type;
    const key = `${FOLDER_KEYS[folder]}/${id}.${ext}`;
    await putObject(key, body, mimeType);

    try {
      const [created] = await db
        .insert(asset)
        .values({
          id,
          type: audioExt
            ? 'audio'
            : modelExt
              ? 'model'
              : textExt
                ? 'text'
                : 'image',
          url: formatS3Url(key),
          mimeType,
          name,
          width: modelExt ? width : undefined,
          depth: modelExt ? depth : undefined,
          height: modelExt ? height : undefined,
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
