import { eq } from 'drizzle-orm';
import { ulid } from 'ulidx';

import { db } from '@/db';
import { user } from '@/db/schema';
import { formatS3Url, getS3Key, putObject } from '@/storage/minio';

import { removeStoredObject } from './asset-lifecycle';

/** Call after authentication; retire the current image only after its replacement commits. */
export async function replaceAvatar(
  userId: string,
  body: Buffer,
  mimeType: string,
  extension: string
) {
  const key = `avatars/${userId}/${ulid()}.${extension}`;
  const url = formatS3Url(key);
  await putObject(key, body, mimeType);

  let oldKey: string | null;
  try {
    oldKey = await db.transaction(async (tx) => {
      // Serialize replacements and read past the auth session's cached image URL.
      const [current] = await tx
        .select({ image: user.image })
        .from(user)
        .where(eq(user.id, userId))
        .for('update');
      if (!current) throw new Error('User not found');
      await tx.update(user).set({ image: url }).where(eq(user.id, userId));
      return getS3Key(current.image ?? '');
    });
  } catch (error) {
    await removeStoredObject(key);
    throw error;
  }

  if (oldKey) await removeStoredObject(oldKey);
  return { image: url };
}
