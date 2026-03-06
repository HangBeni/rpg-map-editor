import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  tokenTemplate,
  tokenTemplateDeleteSchema,
  tokenTemplateInsertSchema,
  tokenTemplateUpdateSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';

export const tokenTemplateRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    return await db.query.tokenTemplate.findMany({
      where: (table, { eq }) => eq(table.createdBy, ctx.auth.user.id),
      orderBy: [desc(tokenTemplate.updatedAt)],
    });
  }),
  post: protectedProcedure
    .input(tokenTemplateInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const [created] = await db
        .insert(tokenTemplate)
        .values({
          id: input.id,
          name: input.name,
          description: input.description,
          iconAssetId: input.iconAssetId,
          metadata: input.metadata ?? {},
          createdBy: ctx.auth.user.id,
        })
        .returning();

      return created;
    }),
  update: protectedProcedure
    .input(tokenTemplateUpdateSchema)
    .mutation(async ({ input, ctx }) => {
      const [updated] = await db
        .update(tokenTemplate)
        .set({
          name: input.name,
          description: input.description,
          iconAssetId: input.iconAssetId,
          metadata: input.metadata,
        })
        .where(
          and(
            eq(tokenTemplate.id, input.id),
            eq(tokenTemplate.createdBy, ctx.auth.user.id)
          )
        )
        .returning();

      if (!updated) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Token template not found',
        });
      }

      return updated;
    }),
  delete: protectedProcedure
    .input(tokenTemplateDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const [deleted] = await db
        .delete(tokenTemplate)
        .where(
          and(
            eq(tokenTemplate.id, input.id),
            eq(tokenTemplate.createdBy, ctx.auth.user.id)
          )
        )
        .returning();

      if (!deleted) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: 'Token template not found',
        });
      }

      return deleted;
    }),
});
