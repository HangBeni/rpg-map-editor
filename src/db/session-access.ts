import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';

import { type db, type DbTransaction } from '@/db';
import { resolveSessionAccess } from '@/db/access';
import { gameSession } from '@/db/schema';
import { touchSession } from '@/db/session-activity';
import { getI18n } from '@/utils/lingui/i18n.server';

/**
 * Read-only access check: owner, GM, or player of the session.
 * Throws FORBIDDEN when denied or expired; with `manage`, also requires owner/GM.
 * Returns the resolved access. Does not lock or refresh anything.
 */
export async function requireSessionAccess(
  connection: Pick<typeof db, 'select'>,
  sessionId: string,
  userId: string,
  manage = false
) {
  const access = await resolveSessionAccess(
    userId,
    { kind: 'play', sessionId },
    connection
  );
  if (!access?.allowed)
    throw new TRPCError({
      code: 'FORBIDDEN',
      message:
        access?.reason === 'expired'
          ? getI18n().t(msg`Session expired`)
          : getI18n().t(msg`Session not available`),
    });
  if (manage && access.role !== 'owner' && access.role !== 'gm')
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: getI18n().t(
        msg`Only session owners and GMs can manage sessions`
      ),
    });
  return access;
}

/**
 * Call inside a transaction: locks the session row, checks access, and
 * refreshes activity (touchSession). Throws FORBIDDEN when the session is
 * missing or expired. Returns the access plus the live session row.
 */
export async function lockSession(
  tx: DbTransaction,
  sessionId: string,
  userId: string,
  manage = false
) {
  await tx
    .select({ id: gameSession.id })
    .from(gameSession)
    .where(eq(gameSession.id, sessionId))
    .for('update');
  const access = await requireSessionAccess(tx, sessionId, userId, manage);
  const session = await touchSession(tx, sessionId);
  if (!session)
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: getI18n().t(msg`Session expired`),
    });
  return { ...access, session };
}
