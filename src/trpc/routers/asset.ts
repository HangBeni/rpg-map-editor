import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  asset,
  assetDeleteSchema,
  assetInsertSchema,
  assetUpdateSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';

export const assetRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return await db.query.asset.findMany({
      where: (table, { eq }) => eq(table.createdBy, ctx.auth.user.id),
      orderBy: [desc(asset.createdAt)],
    });
  }),
  post: protectedProcedure
    .input(assetInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const [created] = await db
        .insert(asset)
        .values({
          id: input.id,
          type: input.type,
          url: input.url,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
          createdBy: ctx.auth.user.id,
        })
        .returning();

      return created;
    }),
  update: protectedProcedure
    .input(assetUpdateSchema)
    .mutation(async ({ input, ctx }) => {
      const existing = await db.query.asset.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!existing || existing.createdBy !== ctx.auth.user.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Asset not found' });
      }

      const [updated] = await db
        .update(asset)
        .set({
          type: input.type,
          url: input.url,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes,
        })
        .where(
          and(eq(asset.id, input.id), eq(asset.createdBy, ctx.auth.user.id))
        )
        .returning();

      return updated;
    }),
  delete: protectedProcedure
    .input(assetDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const [deleted] = await db
        .delete(asset)
        .where(
          and(eq(asset.id, input.id), eq(asset.createdBy, ctx.auth.user.id))
        )
        .returning();

      if (!deleted) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Asset not found' });
      }

      return deleted;
    }),
});
