import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db';
import { tileDefinition } from '@/db/schema';
import {
  tileDefinitionDeleteSchema,
  tileDefinitionInsertSchema,
  tileDefinitionUpdateSchema,
} from '@/db/schemas/tile-definition/validation';
import { publishCollectionChange } from '@/server/collection-sync';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

export const tileDefinitionRouter = router({
  list: protectedProcedure.query(({ ctx: { auth } }) =>
    db
      .select()
      .from(tileDefinition)
      .where(eq(tileDefinition.createdBy, auth.user.id))
      .orderBy(asc(tileDefinition.category), asc(tileDefinition.name))
  ),
  create: protectedProcedure
    .input(tileDefinitionInsertSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      const [created] = await db
        .insert(tileDefinition)
        .values({ ...input, createdBy: auth.user.id })
        .returning();
      if (!created) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      publishCollectionChange(RefetchChannel.tileLibrary);
      return created;
    }),
  update: protectedProcedure
    .input(tileDefinitionUpdateSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      const [updated] = await db
        .update(tileDefinition)
        .set({
          name: input.name,
          character: input.character,
          category: input.category,
          color: input.color,
        })
        .where(
          and(
            eq(tileDefinition.id, input.id),
            eq(tileDefinition.createdBy, auth.user.id)
          )
        )
        .returning();
      if (!updated) throw new TRPCError({ code: 'NOT_FOUND' });
      publishCollectionChange(RefetchChannel.tileLibrary);
      return updated;
    }),
  delete: protectedProcedure
    .input(tileDefinitionDeleteSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      const [deleted] = await db
        .delete(tileDefinition)
        .where(
          and(
            eq(tileDefinition.id, input.id),
            eq(tileDefinition.createdBy, auth.user.id)
          )
        )
        .returning({ id: tileDefinition.id });
      if (!deleted) throw new TRPCError({ code: 'NOT_FOUND' });
      publishCollectionChange(RefetchChannel.tileLibrary);
      return deleted.id;
    }),
});
