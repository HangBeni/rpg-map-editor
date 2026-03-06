import { TRPCError } from '@trpc/server';
import { type SQLWrapper, sql } from 'drizzle-orm';

import { hasMapAccess, isMapOwner } from '@/db/access';

export const assertMapAccess = async (mapId: string, userId: string) => {
  const canAccess = await hasMapAccess(mapId, userId);
  if (!canAccess) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'You do not have access to this map',
    });
  }
};

export const assertMapOwner = async (mapId: string, userId: string) => {
  const owner = await isMapOwner(mapId, userId);
  if (!owner) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Only map owners can perform this action',
    });
  }
};

export const getCurrentTxid = async (tx: {
  execute: (
    query: string | SQLWrapper
  ) =>
    | PromiseLike<{ rows?: Array<{ txid?: string }> }>
    | { rows?: Array<{ txid?: string }> };
}) => {
  const result = (await tx.execute(
    sql<{ txid: string }>`select pg_current_xact_id()::text as txid`
  )) as { rows?: Array<{ txid?: string }> };

  const rawTxid = result.rows?.[0]?.txid;
  const txid = rawTxid ? Number(rawTxid) : Number.NaN;

  if (!Number.isSafeInteger(txid)) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Unable to resolve transaction id for Electric sync',
    });
  }

  return txid;
};
