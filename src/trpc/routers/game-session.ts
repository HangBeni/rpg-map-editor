import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  desc,
  DrizzleQueryError,
  eq,
  inArray,
  sql,
} from 'drizzle-orm';
import { ulid } from 'ulidx';

import { db } from '@/db';
import { resolveSessionAccess } from '@/db/access';
import { gameSession, map, sessionMember, user } from '@/db/schema';
import {
  addSessionMapInputSchema,
  inviteSessionInputSchema,
  sessionInputSchema,
  sessionTileVisibilityInputSchema,
  setSessionRoleInputSchema,
  startSessionInputSchema,
  switchSessionMapInputSchema,
} from '@/db/schemas/game-session/validation';
import {
  joinSession,
  lockSession,
  requireSessionAccess,
} from '@/db/session-access';
import { duplicateAsPlayMap } from '@/db/session-duplicate';
import { publishCollectionChange } from '@/server/collection-sync';
import { listPresence } from '@/server/presence';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

async function retrySerializationFailure<T>(operation: () => Promise<T>) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      const cause = error instanceof DrizzleQueryError ? error.cause : error;
      if (
        attempt >= 2 ||
        !(cause instanceof Error) ||
        !('code' in cause) ||
        cause.code !== '40001'
      )
        throw error;
      // Brief jittered backoff avoids repeated collisions with session activity.
      await new Promise((resolve) =>
        setTimeout(resolve, 25 * 2 ** attempt + Math.random() * 25)
      );
    }
  }
}

async function notifySessionMaps(sessionId: string) {
  publishCollectionChange(RefetchChannel.sessionDiscovery);
  const maps = await db
    .select({ id: map.id })
    .from(map)
    .where(eq(map.sessionId, sessionId));
  for (const { id } of maps) {
    publishCollectionChange(RefetchChannel.mapDetails(id));
    publishCollectionChange(RefetchChannel.mapTokens(id));
    publishCollectionChange(RefetchChannel.mapNotes(id));
  }
}

export const gameSessionRouter = router({
  setTileVisibility: protectedProcedure
    .input(sessionTileVisibilityInputSchema)
    .mutation(async ({ ctx, input }) => {
      await db.transaction(async (tx) => {
        await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
        await tx
          .update(gameSession)
          .set({ showTiles: input.showTiles })
          .where(eq(gameSession.id, input.sessionId));
      });
      await notifySessionMaps(input.sessionId);
    }),
  start: protectedProcedure
    .input(startSessionInputSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await db.transaction(
        async (tx) => {
          const sessionId = ulid();
          await tx.insert(gameSession).values({
            id: sessionId,
            ownerId: ctx.auth.user.id,
            name: input.name,
            lastActivityAt: sql`statement_timestamp()`,
            expiresAt: sql`statement_timestamp() + interval '168 hours'`,
          });
          const { playId } = await duplicateAsPlayMap(
            tx,
            input.sourceMapId,
            sessionId,
            0,
            ctx.auth.user.id
          );
          await tx
            .update(gameSession)
            .set({ currentMapId: playId })
            .where(eq(gameSession.id, sessionId));
          await tx
            .insert(sessionMember)
            .values({ sessionId, userId: ctx.auth.user.id, role: 'owner' });
          return { sessionId, mapId: playId };
        },
        { isolationLevel: 'repeatable read' }
      );
      publishCollectionChange(RefetchChannel.sessionDiscovery);
      return result;
    }),
  addMap: protectedProcedure
    .input(addSessionMapInputSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await retrySerializationFailure(() =>
        db.transaction(
          async (tx) => {
            await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
            const [order] = await tx
              .select({
                next: sql<number>`coalesce(max(${map.sessionOrder}), -1) + 1`,
              })
              .from(map)
              .where(eq(map.sessionId, input.sessionId));
            const { playId } = await duplicateAsPlayMap(
              tx,
              input.sourceMapId,
              input.sessionId,
              order!.next,
              ctx.auth.user.id
            );
            return { sessionId: input.sessionId, mapId: playId };
          },
          { isolationLevel: 'repeatable read' }
        )
      );
      await notifySessionMaps(input.sessionId);
      return result;
    }),
  switchMap: protectedProcedure
    .input(switchSessionMapInputSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await db.transaction(async (tx) => {
        // Only the GM/owner can move the shared map; this is what moves players.
        await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
        const [target] = await tx
          .select({ id: map.id })
          .from(map)
          .where(
            and(
              eq(map.id, input.mapId),
              eq(map.sessionId, input.sessionId),
              eq(map.kind, 'play')
            )
          );
        if (!target)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: ctx.i18n.t(msg`Map does not belong to this session`),
          });
        await tx
          .update(gameSession)
          .set({ currentMapId: target.id })
          .where(eq(gameSession.id, input.sessionId));
        return { mapId: target.id };
      });
      await notifySessionMaps(input.sessionId);
      return result;
    }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const sessions = await db
      .select({
        ...gameSessionColumns,
        role: sessionMember.role,
        currentMapName: map.name,
        expiresInMs: sql<number>`greatest(0, extract(epoch from (${gameSession.expiresAt} - statement_timestamp())) * 1000)::double precision`,
      })
      .from(gameSession)
      .innerJoin(
        sessionMember,
        and(
          eq(sessionMember.sessionId, gameSession.id),
          eq(sessionMember.userId, ctx.auth.user.id)
        )
      )
      .leftJoin(map, eq(map.id, gameSession.currentMapId))
      .where(sql`${gameSession.expiresAt} > statement_timestamp()`)
      .orderBy(desc(gameSession.lastActivityAt), asc(gameSession.id));
    if (!sessions.length) return [];
    const maps = await db
      .select({ id: map.id, sessionId: map.sessionId })
      .from(map)
      .where(
        inArray(
          map.sessionId,
          sessions.map((session) => session.id)
        )
      );
    return sessions.map((session) => ({
      ...session,
      presenceCount: new Set(
        maps
          .filter((playMap) => playMap.sessionId === session.id)
          .flatMap((playMap) => listPresence(playMap.id))
      ).size,
    }));
  }),
  status: protectedProcedure
    .input(sessionInputSchema)
    .query(async ({ ctx, input }) => {
      const access = await resolveSessionAccess(ctx.auth.user.id, {
        kind: 'play',
        sessionId: input.sessionId,
      });
      if (access?.allowed) return { status: 'active' } as const;
      if (access?.reason === 'expired')
        return { status: 'expired', expiresAt: access.expiresAt } as const;
      // Missing sessions and non-members have the same response.
      return { status: 'unavailable' } as const;
    }),
  get: protectedProcedure
    .input(sessionInputSchema)
    .query(async ({ ctx, input }) => {
      return db.transaction(
        async (tx) => {
          const access = await requireSessionAccess(
            tx,
            input.sessionId,
            ctx.auth.user.id
          );
          const maps = await tx
            .select({
              id: map.id,
              name: map.name,
              sourceMapId: map.sourceMapId,
              sessionOrder: map.sessionOrder,
            })
            .from(map)
            .where(
              and(eq(map.sessionId, input.sessionId), eq(map.kind, 'play'))
            )
            .orderBy(asc(map.sessionOrder), asc(map.id));
          const members = await tx
            .select({ id: user.id, name: user.name, role: sessionMember.role })
            .from(sessionMember)
            .innerJoin(user, eq(user.id, sessionMember.userId))
            .where(eq(sessionMember.sessionId, input.sessionId))
            .orderBy(asc(user.name), asc(user.id));
          return {
            ...access.session,
            expiresInMs: access.expiresInMs,
            role: access.role,
            maps,
            members,
          };
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' }
      );
    }),
  join: protectedProcedure
    .input(sessionInputSchema)
    .mutation(({ ctx, input }) =>
      joinSession(input.sessionId, ctx.auth.user.id)
    ),
  invite: protectedProcedure
    .input(inviteSessionInputSchema)
    .mutation(async ({ ctx, input }) => {
      const invited = await db.transaction(async (tx) => {
        await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
        const userIds = [...new Set(input.userIds)];
        const users = await tx
          .select({ id: user.id })
          .from(user)
          .where(inArray(user.id, userIds));
        if (users.length !== userIds.length)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: ctx.i18n.t(msg`One or more users no longer exist`),
          });
        return tx
          .insert(sessionMember)
          .values(
            userIds.map((userId) => ({
              sessionId: input.sessionId,
              userId,
              role: input.role,
            }))
          )
          .onConflictDoNothing()
          .returning({ userId: sessionMember.userId });
      });
      await notifySessionMaps(input.sessionId);
      return { sharedCount: invited.length };
    }),
  setRole: protectedProcedure
    .input(setSessionRoleInputSchema)
    .mutation(async ({ ctx, input }) => {
      await db.transaction(async (tx) => {
        await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
        const [member] = await tx
          .update(sessionMember)
          .set({ role: input.role })
          .where(
            and(
              eq(sessionMember.sessionId, input.sessionId),
              eq(sessionMember.userId, input.userId),
              inArray(sessionMember.role, ['player', 'viewer'])
            )
          )
          .returning({ userId: sessionMember.userId });
        if (!member)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: ctx.i18n.t(
              msg`Only player and viewer members can change roles`
            ),
          });
      });
      await notifySessionMaps(input.sessionId);
    }),
});

const gameSessionColumns = {
  id: gameSession.id,
  name: gameSession.name,
  ownerId: gameSession.ownerId,
  createdAt: gameSession.createdAt,
  lastActivityAt: gameSession.lastActivityAt,
  expiresAt: gameSession.expiresAt,
  currentMapId: gameSession.currentMapId,
};
