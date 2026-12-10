import { msg } from '@lingui/core/macro';
import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';

import { auth } from '@/auth';
import { getI18n } from '@/utils/lingui/i18n.server';

import { replaceAvatar } from './replace-avatar';

const AVATAR_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_SIZE = 5 * 1024 * 1024;

/**
 * Upload the current user's profile picture. The file travels as multipart
 * FormData (never through tRPC JSON), is stored under `avatars/<userId>/`
 * and the S3 URI lands in `user.image`; old-object cleanup follows the commit.
 */
export const updateAvatar = createServerFn({ method: 'POST' })
  .validator((data: unknown) => {
    if (!(data instanceof FormData)) {
      throw new Error('Expected FormData');
    }
    const file = data.get('file');
    if (!(file instanceof File)) {
      throw new Error('Missing file');
    }
    return { file };
  })
  .handler(async ({ data }) => {
    const request = getRequest();
    const i18n = getI18n(request);

    const session = await auth.api.getSession({ headers: request.headers });
    if (!session) {
      throw new Error(
        i18n.t(msg`You must be signed in to update your profile picture`)
      );
    }

    const { file } = data;
    const extension = AVATAR_TYPES[file.type];
    if (!extension) {
      throw new Error(i18n.t(msg`Use a JPEG, PNG or WebP image`));
    }
    if (!file.size || file.size > MAX_SIZE) {
      throw new Error(i18n.t(msg`Image must be at most 5 MB`));
    }

    return replaceAvatar(
      session.user.id,
      Buffer.from(await file.arrayBuffer()),
      file.type,
      extension
    );
  });
