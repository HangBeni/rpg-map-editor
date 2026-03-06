import { TRPCError } from '@trpc/server';
import { asc, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  tokenInstance,
  tokenInstanceDeleteSchema,
  tokenInstanceInsertSchema,
  tokenInstanceListSchema,
  tokenInstanceUpdateInputSchema,
  tokenInstanceUpdateSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess, getCurrentTxid } from '@/trpc/routers/_shared';

export const tokenInstanceRouter = router({
  list: protectedProcedure
    .input(tokenInstanceListSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.query.tokenInstance.findMany({
        where: (table, { eq }) => eq(table.mapId, input.mapId),
        orderBy: [asc(tokenInstance.posX), asc(tokenInstance.posY)],
      });
    }),
  post: protectedProcedure
    .input(tokenInstanceInsertSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(tokenInstance)
          .values({
            id: input.id,
            mapId: input.mapId,
            templateId: input.templateId,
            nameOverride: input.nameOverride,
            posX: input.posX ?? 0,
            posY: input.posY ?? 0,
            rotation: input.rotation ?? 0,
            visibility: input.visibility ?? 'public',
            ownerId: ctx.auth.user.id,
            metadata: input.metadata ?? {},
          })
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: created };
      });
    }),
  update: protectedProcedure
    .input(tokenInstanceUpdateSchema)
    .mutation(async ({ input, ctx }) => {
      const current = await db.query.tokenInstance.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!current) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Token not found' });
      }

      await assertMapAccess(current.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(tokenInstance)
          .set({
            nameOverride: input.nameOverride,
            posX: input.posX,
            posY: input.posY,
            rotation: input.rotation,
            visibility: input.visibility,
            version: input.version ?? sql`${tokenInstance.version} + 1`,
            metadata: input.metadata,
          })
          .where(eq(tokenInstance.id, input.id))
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: updated };
      });
    }),
  delete: protectedProcedure
    .input(tokenInstanceDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const current = await db.query.tokenInstance.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!current) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Token not found' });
      }

      await assertMapAccess(current.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [deleted] = await tx
          .delete(tokenInstance)
          .where(eq(tokenInstance.id, input.id))
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: deleted };
      });
    }),
  move: protectedProcedure
    .input(
      tokenInstanceUpdateInputSchema.pick({
        id: true,
        posX: true,
        posY: true,
      })
    )
    .mutation(async ({ input, ctx }) => {
      const current = await db.query.tokenInstance.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!current) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Token not found' });
      }

      await assertMapAccess(current.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(tokenInstance)
          .set({
            posX: input.posX,
            posY: input.posY,
            version: sql`${tokenInstance.version} + 1`,
          })
          .where(eq(tokenInstance.id, input.id))
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: updated };
      });
    }),
});
