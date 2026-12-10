import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray, or, type SQL } from 'drizzle-orm';

import type { DbTransaction } from '@/db';
import { asset } from '@/db/schema';
import { asList, asRecord } from '@/utils/token-import/shared';

export function getInventoryPortraitIds(metadata: unknown) {
  return [
    ...new Set(
      asList(asRecord(metadata)?.inventory).flatMap((item) => {
        const id = asRecord(item)?.iconAssetId;
        return typeof id === 'string' && id ? [id] : [];
      })
    ),
  ];
}

export async function assertInventoryPortraits(
  tx: Pick<DbTransaction, 'select'>,
  ids: string[],
  userId: string,
  message: string,
  existingAccess?: SQL
) {
  await lockInventoryPortraits(
    tx,
    ids,
    message,
    or(eq(asset.createdBy, userId), existingAccess)
  );
}

export async function lockInventoryPortraits(
  tx: Pick<DbTransaction, 'select'>,
  ids: string[],
  message: string,
  access?: SQL
) {
  const sortedIds = [...new Set(ids)].sort();
  for (let offset = 0; offset < sortedIds.length; offset += 500) {
    const batch = sortedIds.slice(offset, offset + 500);
    const rows = await tx
      .select({ id: asset.id })
      .from(asset)
      .where(and(inArray(asset.id, batch), eq(asset.type, 'image'), access))
      .orderBy(asc(asset.id))
      .for('key share');
    if (rows.length !== batch.length)
      throw new TRPCError({ code: 'NOT_FOUND', message });
  }
}
