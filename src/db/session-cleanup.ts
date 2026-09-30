import { TRPCError } from '@trpc/server';
import { and, eq, lte, sql } from 'drizzle-orm';

import { db } from '@/db';
import { gameSession, map } from '@/db/schema';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Keep activity and its write atomic, with session locks before map locks. */
export async function withMapSessionActivity<T>(
  mapId: string,
  write: (tx: Transaction) => Promise<T>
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
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Session expired' });
      }
    }
    return write(tx);
  });
}

/** Call within the meaningful activity transaction, before locking any maps.
 * Reads and presence must never call this helper. A missing result denies the write.
 */
export async function touchSession(tx: Transaction, sessionId: string) {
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
      expiresAt: sql`statement_timestamp() + interval '168 hours'`,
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

export async function cleanupExpiredSessions() {
  // DELETE locks each row and rechecks expiry after a concurrent touch commits.
  // Foreign keys cascade only to session membership and play-map content.
  return db
    .delete(gameSession)
    .where(lte(gameSession.expiresAt, sql`statement_timestamp()`))
    .returning({ id: gameSession.id });
}
