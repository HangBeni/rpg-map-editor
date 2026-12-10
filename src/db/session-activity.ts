import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import { gameSession, map } from '@/db/schema';
import { sessionExpirySql } from '@/db/session-time';

/** Keep activity and its write atomic, with session locks before map locks. */
export async function withMapSessionActivity<T>(
  mapId: string,
  write: (tx: DbTransaction) => Promise<T>
) {
  return db.transaction(async (tx) => {
    const [selectedMap] = await tx
      .select({ kind: map.kind, sessionId: map.sessionId })
      .from(map)
      .where(eq(map.id, mapId));
    if (!selectedMap) throw new TRPCError({ code: 'NOT_FOUND' });
    if (selectedMap.kind === 'play') {
      if (
        !selectedMap.sessionId ||
        !(await touchSession(tx, selectedMap.sessionId))
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`Session expired`),
        });
      }
    }
    return write(tx);
  });
}

/**
 * Call inside a transaction, before locking any maps: locks the session row
 * and, if it is not expired, refreshes lastActivityAt/expiresAt. Returns the
 * updated row, or null when the session is missing or expired (deny the write).
 * Reads and presence must never call it.
 */
export async function touchSession(tx: DbTransaction, sessionId: string) {
  const [locked] = await tx
    .select({ id: gameSession.id })
    .from(gameSession)
    .where(eq(gameSession.id, sessionId))
    .for('update');
  if (!locked) return null;

  // Use the database clock after acquiring the lock; never revive an expired row.
  const [updated] = await tx
    .update(gameSession)
    .set({
      lastActivityAt: sql`statement_timestamp()`,
      expiresAt: sessionExpirySql,
    })
    .where(
      and(
        eq(gameSession.id, sessionId),
        sql`${gameSession.expiresAt} > statement_timestamp()`
      )
    )
    .returning();
  return updated ?? null;
}
