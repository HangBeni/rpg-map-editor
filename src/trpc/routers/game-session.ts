import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { ulid } from 'ulidx';

import { db, type DbTransaction } from '@/db';
import { resolveSessionAccess } from '@/db/access';
import { retrySerializationFailure } from '@/db/retry';
import {
  gameSession,
  gmHelperNote,
  gmSessionCue,
  map,
  mapMember,
  sessionMember,
  user,
} from '@/db/schema';
import {
  addSessionMapInputSchema,
  inviteSessionInputSchema,
  joinGuestInputSchema,
  revokeSessionInputSchema,
  sessionInputSchema,
  sessionGuestAccessInputSchema,
  sessionMapInputSchema,
  sessionTileVisibilityInputSchema,
  setSessionRoleInputSchema,
  startSessionInputSchema,
} from '@/db/schemas/game-session/validation';
import { lockSession, requireSessionAccess } from '@/db/session-access';
import { deleteGameSession } from '@/db/session-cleanup';
import { duplicateAsPlayMap } from '@/db/session-duplicate';
import { sessionExpirySql, sessionRemainingMsSql } from '@/db/session-time';
import { removeUnusedGmHelperAsset } from '@/server/asset-lifecycle';
import { listPresence } from '@/server/presence';

import { procedure, protectedProcedure, router } from '../init';

export const gameSessionRouter = router({
  guestAvailability: procedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'GET',
        path: '/game-session/guest-availability',
      },
    })
    .input(sessionInputSchema)
    .query(async ({ input }) => {
      const [session] = await db
        .select({ id: gameSession.id })
        .from(gameSession)
        .where(
          and(
            eq(gameSession.id, input.sessionId),
            eq(gameSession.allowGuests, true),
            sql`${gameSession.expiresAt} > statement_timestamp()`
          )
        );
      return !!session;
    }),
  setGuestAccess: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/set-guest-access',
      },
    })
    .input(sessionGuestAccessInputSchema)
    .mutation(async ({ ctx, input }) => {
      await db.transaction(async (tx) => {
        await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
        await tx
          .update(gameSession)
          .set({ allowGuests: input.allowGuests })
          .where(eq(gameSession.id, input.sessionId));
      });
    }),
  joinAsGuest: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/join-as-guest',
      },
    })
    .input(joinGuestInputSchema)
    .mutation(async ({ ctx, input }) => {
      if (!ctx.auth.user.isAnonymous)
        throw new TRPCError({ code: 'FORBIDDEN' });
      await db.transaction(async (tx) => {
        await tx
          .select({ id: user.id })
          .from(user)
          .where(eq(user.id, ctx.auth.user.id))
          .for('update');
        const [otherMembership] = await tx
          .select({ sessionId: sessionMember.sessionId })
          .from(sessionMember)
          .where(
            and(
              eq(sessionMember.userId, ctx.auth.user.id),
              ne(sessionMember.sessionId, input.sessionId)
            )
          )
          .limit(1);
        if (otherMembership) throw new TRPCError({ code: 'FORBIDDEN' });
        const [session] = await tx
          .select({ id: gameSession.id })
          .from(gameSession)
          .where(
            and(
              eq(gameSession.id, input.sessionId),
              eq(gameSession.allowGuests, true),
              sql`${gameSession.expiresAt} > statement_timestamp()`
            )
          )
          .for('update');
        if (!session)
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: ctx.i18n.t(msg`Session not available`),
          });
        await tx
          .update(user)
          .set({ name: input.name })
          .where(eq(user.id, ctx.auth.user.id));
        await tx
          .insert(sessionMember)
          .values({
            sessionId: input.sessionId,
            userId: ctx.auth.user.id,
            role: 'player',
          })
          .onConflictDoNothing();
      });
    }),
  setTileVisibility: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/set-tile-visibility',
      },
    })
    .input(sessionTileVisibilityInputSchema)
    .mutation(async ({ ctx, input }) => {
      await db.transaction(async (tx) => {
        await lockSession(tx, input.sessionId, ctx.auth.user.id, true);
        await tx
          .update(gameSession)
          .set({ showTiles: input.showTiles })
          .where(eq(gameSession.id, input.sessionId));
      });
    }),
  start: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/start',
      },
    })
    .input(startSessionInputSchema)
    .mutation(async ({ ctx, input }) => {
      if (ctx.auth.user.isAnonymous) throw new TRPCError({ code: 'FORBIDDEN' });
      const result = await retrySerializationFailure(() =>
        db.transaction(
          async (tx) => {
            const sessionId = ulid();
            await tx.insert(gameSession).values({
              id: sessionId,
              ownerId: ctx.auth.user.id,
              name: input.name,
              allowGuests: input.allowGuests,
              lastActivityAt: sql`statement_timestamp()`,
              expiresAt: sessionExpirySql,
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
            // Users shared on the source map join the session with the same role.
            const shared = await tx
              .select({ userId: mapMember.userId, role: mapMember.role })
              .from(mapMember)
              .where(eq(mapMember.mapId, input.sourceMapId));
            if (shared.length) {
              await tx
                .insert(sessionMember)
                .values(
                  shared
                    .filter(
                      (member) =>
                        member.userId !== ctx.auth.user.id &&
                        member.role !== 'owner'
                    )
                    .map((member) => ({
                      sessionId,
                      userId: member.userId,
                      role: member.role,
                    }))
                )
                .onConflictDoNothing();
            }
            return { sessionId, mapId: playId };
          },
          { isolationLevel: 'repeatable read' }
        )
      );
      return result;
    }),
  addMap: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/add-map',
      },
    })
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
      return result;
    }),
  removeMap: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/remove-map',
      },
    })
    .input(sessionMapInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { sessionId, mapId } = input;
      const assets = await db.transaction(async (tx) => {
        const { session } = await lockSession(
          tx,
          sessionId,
          ctx.auth.user.id,
          true
        );
        if (!session.currentMapId || session.currentMapId === mapId)
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(
              msg`Share another map before removing this one`
            ),
          });

        const target = and(
          eq(map.id, mapId),
          eq(map.sessionId, sessionId),
          eq(map.kind, 'play')
        );
        const [playMap] = await tx
          .select({ id: map.id })
          .from(map)
          .where(target);
        if (!playMap)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: ctx.i18n.t(msg`Map does not belong to this session`),
          });

        const helpers = await tx
          .select({
            assetId: gmHelperNote.assetId,
            imageAssetIds: gmHelperNote.imageAssetIds,
          })
          .from(gmHelperNote)
          .where(eq(gmHelperNote.mapId, mapId));
        const cueAssets = await clearSessionMapCues(
          tx,
          sessionId,
          session.currentMapId,
          mapId
        );
        await tx.delete(map).where(target);
        return new Set([
          ...cueAssets,
          ...helpers.flatMap(({ assetId, imageAssetIds }) => [
            assetId,
            ...imageAssetIds,
          ]),
        ]);
      });
      await Promise.all([...assets].map(removeUnusedGmHelperAsset));
    }),
  switchMap: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/switch-map',
      },
    })
    .input(sessionMapInputSchema)
    .mutation(async ({ ctx, input }) => {
      const result = await db.transaction(async (tx) => {
        // Only the GM/owner can move the shared map; this is what moves players.
        const { session } = await lockSession(
          tx,
          input.sessionId,
          ctx.auth.user.id,
          true
        );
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
        const assets =
          session.currentMapId !== target.id
            ? await clearSessionMapCues(tx, input.sessionId, target.id)
            : [];
        await tx
          .update(gameSession)
          .set({ currentMapId: target.id })
          .where(eq(gameSession.id, input.sessionId));
        return { mapId: target.id, assets };
      });
      await Promise.all(result.assets.map(removeUnusedGmHelperAsset));
      return { mapId: result.mapId };
    }),
  list: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'GET',
        path: '/game-session/list',
      },
    })
    .query(async ({ ctx }) => {
      const sessions = await db
        .select({
          ...gameSessionColumns,
          role: sessionMember.role,
          currentMapName: map.name,
          expiresInMs: sessionRemainingMsSql,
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
      const members = await db
        .select({
          sessionId: sessionMember.sessionId,
          userId: sessionMember.userId,
          role: sessionMember.role,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
        })
        .from(sessionMember)
        .innerJoin(user, eq(user.id, sessionMember.userId))
        .where(
          inArray(
            sessionMember.sessionId,
            sessions.map((session) => session.id)
          )
        );
      return sessions.map((session) => {
        const present = new Set(
          maps
            .filter((playMap) => playMap.sessionId === session.id)
            .flatMap((playMap) => listPresence(playMap.id))
        );
        const sessionMembers = members
          .filter((member) => member.sessionId === session.id)
          .map((member) => ({
            id: member.userId,
            name: member.name,
            username: member.username,
            displayUsername: member.displayUsername,
            showName: member.showName,
            role: member.role,
          }));
        return {
          ...session,
          presenceCount: present.size,
          otherPresenceCount: present.has(ctx.auth.user.id)
            ? present.size - 1
            : present.size,
          // Presence-based: the owner is always a member, so membership would disable deletion forever.
          gmOrOwnerPresent: members.some(
            (member) =>
              member.sessionId === session.id &&
              member.userId !== ctx.auth.user.id &&
              present.has(member.userId) &&
              (member.role === 'owner' || member.role === 'gm')
          ),
          presentUserIds: Array.from(present),
          members: sessionMembers,
        };
      });
    }),
  status: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'GET',
        path: '/game-session/status',
      },
    })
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
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'GET',
        path: '/game-session/get',
      },
    })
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
            .select({
              id: user.id,
              name: user.name,
              username: user.username,
              displayUsername: user.displayUsername,
              showName: user.showName,
              isAnonymous: user.isAnonymous,
              role: sessionMember.role,
            })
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
  delete: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/delete',
      },
    })
    .input(sessionInputSchema)
    .mutation(({ ctx, input }) =>
      deleteGameSession(input.sessionId, ctx.auth.user.id)
    ),
  invite: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/invite',
      },
    })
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
      return { sharedCount: invited.length };
    }),
  setRole: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/set-role',
      },
    })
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
    }),
  revoke: protectedProcedure
    .meta({
      openapi: {
        tags: ['Game Session'],
        method: 'POST',
        path: '/game-session/revoke',
      },
    })
    .input(revokeSessionInputSchema)
    .mutation(async ({ ctx, input }) => {
      const { userId } = await db.transaction(async (tx) => {
        const access = await lockSession(
          tx,
          input.sessionId,
          ctx.auth.user.id,
          true
        );
        const session = access.session;
        const [removed] = await tx
          .delete(sessionMember)
          .where(
            and(
              eq(sessionMember.sessionId, session.id),
              eq(sessionMember.userId, input.userId),
              inArray(sessionMember.role, ['player', 'viewer'])
            )
          )
          .returning({ userId: sessionMember.userId });
        if (!removed)
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: ctx.i18n.t(
              msg`Only players and viewers can be removed from a session`
            ),
          });
        return { userId: removed.userId };
      });
      return { userId };
    }),
});

async function clearSessionMapCues(
  tx: DbTransaction,
  sessionId: string,
  sharedMapId: string,
  removedMapId?: string
) {
  const target = and(
    eq(gmSessionCue.sessionId, sessionId),
    removedMapId ? eq(gmSessionCue.mapId, removedMapId) : undefined
  );
  const previous = await tx
    .select({
      assetId: gmSessionCue.assetId,
      imageAssetIds: gmSessionCue.imageAssetIds,
    })
    .from(gmSessionCue)
    .where(target);
  // Keep the slot's revision monotonic when the old map is deleted.
  await tx
    .update(gmSessionCue)
    .set({
      mapId: sharedMapId,
      kind: 'cleared',
      status: 'cleared',
      helperNoteId: null,
      textBody: null,
      assetId: null,
      imageAssetIds: [],
      imageIndex: 0,
      altText: null,
      positionMs: 0,
      startedAt: null,
      updatedAt: sql`statement_timestamp()`,
      revision: sql`${gmSessionCue.revision} + 1`,
    })
    .where(target);
  return previous.flatMap(({ assetId, imageAssetIds }) => [
    assetId,
    ...imageAssetIds,
  ]);
}

const gameSessionColumns = {
  id: gameSession.id,
  name: gameSession.name,
  ownerId: gameSession.ownerId,
  createdAt: gameSession.createdAt,
  lastActivityAt: gameSession.lastActivityAt,
  expiresAt: gameSession.expiresAt,
  currentMapId: gameSession.currentMapId,
  allowGuests: gameSession.allowGuests,
};
