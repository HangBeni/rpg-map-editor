import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { ulid } from 'ulidx';

import { auth } from '@/auth';
import { db } from '@/db';
import { user } from '@/db/schema';
import {
  formatS3Url,
  getObject,
  getS3Key,
  putObject,
  removeObject,
} from '@/storage/minio';
import { getI18n } from '@/utils/lingui/i18n.server';

import { imageManipulationSchema, manipulateImage } from './image-manipulation';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * Crop and/or rotate the current user's profile picture. The result is
 * written under `avatars/<userId>/` and lands in `user.image`; the previous
 * object is removed.
 */
export const manipulateAvatar = createServerFn({ method: 'POST' })
  .validator((data) => imageManipulationSchema.parse(data))
  .handler(async ({ data }) => {
    const request = getRequest();
    const i18n = getI18n(request);

    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      throw new Error(
        i18n.t(msg`You must be signed in to update your profile picture`)
      );
    }

    // Read the user row, not the session: the session cookie cache can lag
    // behind a fresh avatar upload.
    const [row] = await db
      .select({ image: user.image })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);
    const oldKey = getS3Key(row?.image ?? '');
    if (!oldKey) {
      throw new Error(i18n.t(msg`You have no profile picture to edit`));
    }
    const ext = (oldKey.split('.').pop() ?? '').toLowerCase();
    const mimeType = MIME_BY_EXT[ext];
    if (!mimeType) {
      throw new Error(i18n.t(msg`This profile picture cannot be edited`));
    }

    const original = await getObject(oldKey);
    const output = await manipulateImage(
      original,
      Number(data.rotation),
      data.crop ?? null
    );

    const key = `avatars/${session.user.id}/${ulid()}.${ext}`;
    await putObject(key, output, mimeType);
    await removeObject(oldKey).catch(() => undefined);
    const url = formatS3Url(key);
    await db
      .update(user)
      .set({ image: url })
      .where(eq(user.id, session.user.id));
    return { image: url };
  });
