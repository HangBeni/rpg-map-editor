import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';

import { db } from '@/db';
import { resolveSessionAccess } from '@/db/access';
import { gameSession } from '@/db/schema';
import { touchSession } from '@/db/session-cleanup';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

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
          ? 'Session expired'
          : 'Session not available',
    });
  if (manage && access.role !== 'owner' && access.role !== 'gm')
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Only session owners and GMs can manage sessions',
    });
  return access;
}

export async function lockSession(
  tx: Transaction,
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
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Session expired' });
  return { ...access, session };
}

export async function joinSession(sessionId: string, userId: string) {
  const { session } = await db.transaction((tx) =>
    lockSession(tx, sessionId, userId)
  );
  return {
    sessionId: session.id,
    mapId: session.currentMapId,
    expiresAt: session.expiresAt,
  };
}
