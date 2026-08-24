import { and, eq, lt, sql } from 'drizzle-orm';

import { db } from '@/db';
import { mapPresence } from '@/db/schema';
import { mapPresenceConnectionSchema } from '@/db/schemas/map-presence/validation';

import { protectedProcedure, router } from '../init';
import { assertMapAccess } from './_shared';

const stalePresenceCutoff = sql`now() - interval '15 seconds'`;

function getPresenceUsername(user: {
  displayUsername?: string | null;
  id: string;
  name: string;
  username?: string | null;
}) {
  return (
    user.displayUsername?.trim() ||
    user.username?.trim() ||
    user.name.trim() ||
    user.id
  );
}

export const mapPresenceRouter = router({
  touch: protectedProcedure
    .input(mapPresenceConnectionSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      await assertMapAccess(input.mapId, auth.user.id);

      const username = getPresenceUsername(auth.user);
      await db.transaction(async (transaction) => {
        await transaction
          .delete(mapPresence)
          .where(
            and(
              eq(mapPresence.mapId, input.mapId),
              lt(mapPresence.lastSeenAt, stalePresenceCutoff)
            )
          );

        await transaction
          .insert(mapPresence)
          .values({
            mapId: input.mapId,
            userId: auth.user.id,
            connectionId: input.connectionId,
            username,
          })
          .onConflictDoUpdate({
            target: [
              mapPresence.mapId,
              mapPresence.userId,
              mapPresence.connectionId,
            ],
            set: {
              username,
              lastSeenAt: sql`now()`,
            },
          });
      });

      return { username };
    }),
  leave: protectedProcedure
    .input(mapPresenceConnectionSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      await assertMapAccess(input.mapId, auth.user.id);

      await db
        .delete(mapPresence)
        .where(
          and(
            eq(mapPresence.mapId, input.mapId),
            eq(mapPresence.userId, auth.user.id),
            eq(mapPresence.connectionId, input.connectionId)
          )
        );

      return { connectionId: input.connectionId };
    }),
});
