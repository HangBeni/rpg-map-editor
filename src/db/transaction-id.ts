import { sql } from 'drizzle-orm';

import type { db } from '@/db';

type DatabaseTransaction = Parameters<
  Parameters<(typeof db)['transaction']>[0]
>[0];

const MAX_POSTGRES_TRANSACTION_ID = 0xffff_ffff;

export async function getTransactionId(
  transaction: DatabaseTransaction
): Promise<number> {
  const result = await transaction.execute<{ txid: string }>(
    sql`SELECT pg_current_xact_id()::xid::text AS txid`
  );
  const rawTransactionId = result.rows[0]?.txid;

  if (!rawTransactionId || !/^\d+$/.test(rawTransactionId)) {
    throw new Error('PostgreSQL returned an invalid transaction ID');
  }

  const transactionId = Number.parseInt(rawTransactionId, 10);
  if (
    !Number.isInteger(transactionId) ||
    transactionId < 0 ||
    transactionId > MAX_POSTGRES_TRANSACTION_ID
  ) {
    throw new Error('PostgreSQL transaction ID is outside the xid range');
  }

  return transactionId;
}
