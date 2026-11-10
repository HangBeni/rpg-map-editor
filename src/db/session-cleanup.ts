import { i18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, lte, sql } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import {
  gameSession,
  gmHelperNote,
  gmSessionCue,
  map,
  sessionMember,
} from '@/db/schema';
import { listPresence } from '@/server/presence';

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

/** Captures session media, then deletes the session rows. Call within a transaction after locking the sessions. */
export async function deleteGameSessions(
  tx: DbTransaction,
  sessionIds: string[]
) {
  // Capture media before the cascade removes play notes and presentation slots.
  const helpers = await tx
    .select({ assetId: gmHelperNote.assetId })
    .from(gmHelperNote)
    .innerJoin(map, eq(map.id, gmHelperNote.mapId))
    .where(inArray(map.sessionId, sessionIds));
  const cues = await tx
    .select({ assetId: gmSessionCue.assetId })
    .from(gmSessionCue)
    .where(inArray(gmSessionCue.sessionId, sessionIds));
  await tx.delete(gameSession).where(inArray(gameSession.id, sessionIds));
  return [...new Set([...helpers, ...cues].map(({ assetId }) => assetId))];
}

async function removeSessionAssets(assetIds: (string | null)[]) {
  if (!assetIds.length) return;
  const { removeUnusedGmHelperAsset } =
    await import('@/server/asset-lifecycle');
  await Promise.all(
    assetIds.map((assetId) => removeUnusedGmHelperAsset(assetId))
  );
}

/** Deletes a session for one of its members. Refuses while another owner or GM is present. */
export async function deleteGameSession(sessionId: string, userId: string) {
  const assets = await db.transaction(async (tx) => {
    const [session] = await tx
      .select({ id: gameSession.id })
      .from(gameSession)
      .where(eq(gameSession.id, sessionId))
      .for('update');
    if (!session)
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: i18n.t(msg`Session not found`),
      });
    const [member] = await tx
      .select({ userId: sessionMember.userId, role: sessionMember.role })
      .from(sessionMember)
      .where(
        and(
          eq(sessionMember.sessionId, session.id),
          eq(sessionMember.userId, userId)
        )
      );
    if (!member)
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: i18n.t(msg`Session not available`),
      });
    if (member.role !== 'owner' && member.role !== 'gm')
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: i18n.t(msg`Only session owners and GMs can delete sessions`),
      });
    const present = new Set(
      (
        await tx
          .select({ id: map.id })
          .from(map)
          .where(and(eq(map.sessionId, session.id), eq(map.kind, 'play')))
      ).flatMap((playMap) => listPresence(playMap.id))
    );
    if (present.size) {
      const hosts = await tx
        .select({ userId: sessionMember.userId, role: sessionMember.role })
        .from(sessionMember)
        .where(
          and(
            eq(sessionMember.sessionId, session.id),
            inArray(sessionMember.userId, [...present])
          )
        );
      if (
        hosts.some(
          (host) =>
            host.userId !== userId &&
            (host.role === 'owner' || host.role === 'gm')
        )
      )
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`A session owner or GM is still in the session`),
        });
    }
    return deleteGameSessions(tx, [session.id]);
  });
  await removeSessionAssets(assets);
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
    const assets = await deleteGameSessions(
      tx,
      expired.map(({ id }) => id)
    );
    return { removed: expired, assets };
  });
  await removeSessionAssets(assets);
  return removed;
}
