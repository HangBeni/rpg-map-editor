import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  mapMember,
  mapMemberDeleteSchema,
  mapMemberInsertSchema,
  mapMemberListSchema,
  mapMemberUpdateSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess, assertMapOwner } from '@/trpc/routers/_shared';

export const mapMemberRouter = router({
  list: protectedProcedure
    .input(mapMemberListSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.query.mapMember.findMany({
        where: (table, { eq }) => eq(table.mapId, input.mapId),
        orderBy: [asc(mapMember.joinedAt)],
      });
    }),
  post: protectedProcedure
    .input(mapMemberInsertSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapOwner(input.mapId, ctx.auth.user.id);

      const [created] = await db
        .insert(mapMember)
        .values({
          mapId: input.mapId,
          userId: input.userId,
          role: input.role ?? 'player',
        })
        .onConflictDoUpdate({
          target: [mapMember.mapId, mapMember.userId],
          set: {
            role: input.role ?? 'player',
          },
        })
        .returning();

      return created;
    }),
  update: protectedProcedure
    .input(mapMemberUpdateSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapOwner(input.mapId, ctx.auth.user.id);

      const [updated] = await db
        .update(mapMember)
        .set({ role: input.role })
        .where(
          and(
            eq(mapMember.mapId, input.mapId),
            eq(mapMember.userId, input.userId)
          )
        )
        .returning();

      return updated;
    }),
  delete: protectedProcedure
    .input(mapMemberDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const isSelfRemoval = input.userId === ctx.auth.user.id;

      if (!isSelfRemoval) {
        await assertMapOwner(input.mapId, ctx.auth.user.id);
      }

      if (isSelfRemoval) {
        const mapRow = await db.query.map.findFirst({
          where: (table, { eq }) => eq(table.id, input.mapId),
        });

        if (mapRow?.ownerId === input.userId) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Map owners cannot remove themselves',
          });
        }
      }

      const [deleted] = await db
        .delete(mapMember)
        .where(
          and(
            eq(mapMember.mapId, input.mapId),
            eq(mapMember.userId, input.userId)
          )
        )
        .returning();

      return deleted;
    }),
  myRole: protectedProcedure
    .input(mapMemberListSchema)
    .query(async ({ input, ctx }) => {
      const mapRow = await db.query.map.findFirst({
        where: (table, { eq }) => eq(table.id, input.mapId),
      });

      if (!mapRow) {
        return null;
      }

      if (mapRow.ownerId === ctx.auth.user.id) {
        return { role: 'owner' as const };
      }

      const membership = await db.query.mapMember.findFirst({
        where: (table, { and, eq }) =>
          and(eq(table.mapId, input.mapId), eq(table.userId, ctx.auth.user.id)),
      });

      return membership ? { role: membership.role } : null;
    }),
});
