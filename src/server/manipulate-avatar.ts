import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';

import { auth } from '@/auth';
import { db } from '@/db';
import { user } from '@/db/schema';
import { getObject, getS3Key } from '@/storage/minio';
import { getI18n } from '@/utils/lingui/i18n.server';

import { imageManipulationSchema, manipulateImage } from './image-manipulation';
import { replaceAvatar } from './replace-avatar';

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/**
 * Replace `user.image` with a cropped/rotated image under `avatars/<userId>/`.
 * Removing the previous object is best-effort.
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

    return replaceAvatar(session.user.id, output, mimeType, ext);
  });
