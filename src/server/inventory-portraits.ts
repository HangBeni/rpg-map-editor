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
  if (!ids.length) return;
  const rows = await tx
    .select({ id: asset.id })
    .from(asset)
    .where(
      and(
        inArray(asset.id, ids),
        eq(asset.type, 'image'),
        or(eq(asset.createdBy, userId), existingAccess)
      )
    )
    .orderBy(asc(asset.id))
    .for('key share');
  if (rows.length !== ids.length)
    throw new TRPCError({ code: 'NOT_FOUND', message });
}
