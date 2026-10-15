import { TRPCError } from '@trpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import { asset, gmHelperNote } from '@/db/schema';
import { getPresignedUrl, getS3Key } from '@/storage/minio';

/** Caller must authorize the note/session before resolving its media. */
export async function resolveGmMediaUrls(ids: (string | null)[]) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (!unique.length) return ids.map(() => null);
  const rows = await db
    .select({ id: asset.id, url: asset.url })
    .from(asset)
    .where(inArray(asset.id, unique));
  const urls = new Map(
    await Promise.all(
      rows.map(async (row) => {
        const key = getS3Key(row.url);
        return [row.id, key ? await getPresignedUrl(key) : null] as const;
      })
    )
  );
  return ids.map((id) => (id ? (urls.get(id) ?? null) : null));
}

export async function assertAttachableGmMedia(
  tx: DbTransaction,
  assetIds: string[],
  expectedType: 'image' | 'audio',
  mapId: string,
  userId: string
) {
  const unique = [...new Set(assetIds)];
  if (!unique.length)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'At least one picture is required.',
    });
  const rows = await tx
    .select({ id: asset.id, type: asset.type, createdBy: asset.createdBy })
    .from(asset)
    .where(inArray(asset.id, unique))
    .for('key share');
  const byId = new Map(rows.map((row) => [row.id, row]));
  for (const id of unique) {
    const row = byId.get(id);
    if (!row || row.type !== expectedType)
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Invalid helper media',
      });
  }
  const foreignIds = rows
    .filter((row) => row.createdBy !== userId)
    .map((row) => row.id);
  if (!foreignIds.length) return;
  const references = await tx
    .select({
      assetId: gmHelperNote.assetId,
      imageAssetIds: gmHelperNote.imageAssetIds,
    })
    .from(gmHelperNote)
    .where(
      and(
        eq(gmHelperNote.mapId, mapId),
        sql`(${inArray(gmHelperNote.assetId, foreignIds)} OR ${gmHelperNote.imageAssetIds} && ARRAY[${sql.join(
          foreignIds.map((id) => sql`${id}`),
          sql`, `
        )}]::text[])`
      )
    );
  const referenced = new Set(
    references.flatMap((row) => [row.assetId, ...row.imageAssetIds])
  );
  if (foreignIds.some((id) => !referenced.has(id)))
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Media is not available to this GM',
    });
}
