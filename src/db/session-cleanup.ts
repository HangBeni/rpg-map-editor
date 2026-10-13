import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';

import { db } from '@/db';
import { gameSession, gmHelperNote, gmSessionCue, map } from '@/db/schema';
import { publishCollectionChange } from '@/server/collection-sync';
import { RefetchChannel } from '@/utils/refetch-channels';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Keep activity and its write atomic, with session locks before map locks. */
export async function withMapSessionActivity<T>(
  mapId: string,
  write: (tx: Transaction) => Promise<T>
) {
  const { result, isPlay } = await db.transaction(async (tx) => {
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
    return { result: await write(tx), isPlay: selectedMap.kind === 'play' };
  });
  if (isPlay) publishCollectionChange(RefetchChannel.sessionDiscovery);
  return result;
}

/** Call within the activity transaction, before locking any maps; reads and presence must never call it. A missing result denies the write. */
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
  const { removed, assets } = await db.transaction(async (tx) => {
    // Lock sessions before maps/content; a concurrent activity touch rechecks expiry.
    const expired = await tx
      .select({ id: gameSession.id })
      .from(gameSession)
      .where(lte(gameSession.expiresAt, sql`statement_timestamp()`))
      .orderBy(gameSession.id)
      .for('update');
    if (!expired.length) return { removed: [], assets: [] };
    const ids = expired.map(({ id }) => id);
    // Capture media before the cascade removes play notes and presentation slots.
    const helpers = await tx
      .select({ id: gmHelperNote.assetId })
      .from(gmHelperNote)
      .innerJoin(map, eq(map.id, gmHelperNote.mapId))
      .where(inArray(map.sessionId, ids));
    const cues = await tx
      .select({ id: gmSessionCue.assetId })
      .from(gmSessionCue)
      .where(inArray(gmSessionCue.sessionId, ids));
    const removed = await tx
      .delete(gameSession)
      .where(inArray(gameSession.id, ids))
      .returning({ id: gameSession.id });
    return {
      removed,
      assets: [...new Set([...helpers, ...cues].map(({ id }) => id))],
    };
  });
  if (removed.length) publishCollectionChange(RefetchChannel.sessionDiscovery);
  if (assets.length) {
    const { removeUnusedGmHelperAsset } =
      await import('@/server/asset-lifecycle');
    await Promise.all(
      assets.map((assetId) => removeUnusedGmHelperAsset(assetId))
    );
  }
  return removed;
}
