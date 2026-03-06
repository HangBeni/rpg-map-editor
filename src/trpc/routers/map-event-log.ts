import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  mapEventLog,
  mapEventLogDeleteSchema,
  mapEventLogInsertSchema,
  mapEventLogListSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess } from '@/trpc/routers/_shared';

export const mapEventLogRouter = router({
  list: protectedProcedure
    .input(mapEventLogListSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.query.mapEventLog.findMany({
        where: (table, { eq }) => eq(table.mapId, input.mapId),
        orderBy: [desc(mapEventLog.createdAt)],
        limit: input.limit ?? 200,
      });
    }),
  post: protectedProcedure
    .input(mapEventLogInsertSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      const [created] = await db
        .insert(mapEventLog)
        .values({
          mapId: input.mapId,
          eventType: input.eventType,
          payload: input.payload ?? {},
        })
        .returning();

      return created;
    }),
  delete: protectedProcedure
    .input(mapEventLogDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const current = await db.query.mapEventLog.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!current) {
        return null;
      }

      await assertMapAccess(current.mapId, ctx.auth.user.id);

      const [deleted] = await db
        .delete(mapEventLog)
        .where(
          and(
            eq(mapEventLog.id, input.id),
            eq(mapEventLog.mapId, current.mapId)
          )
        )
        .returning();

      return deleted ?? null;
    }),
});
