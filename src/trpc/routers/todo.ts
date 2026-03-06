import { asc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  todo,
  todoDeleteSchema,
  todoInsertSchema,
  todoUpdateSchema,
} from '@/db/schemas/todo';
import { protectedProcedure, router } from '@/trpc/init';
import { getCurrentTxid } from '@/trpc/routers/_shared';

export const todoRouter = router({
  get: protectedProcedure.query(async () => {
    return await db.query.todo.findMany({ orderBy: ({ id }) => [asc(id)] });
  }),
  post: protectedProcedure
    .input(todoInsertSchema)
    .mutation(async ({ input }) => {
      return await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(todo)
          .values({
            id: input.id,
            value: input.value,
            completed: input.completed ?? false,
          })
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: created };
      });
    }),
  update: protectedProcedure
    .input(todoUpdateSchema)
    .mutation(async ({ input }) => {
      return await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(todo)
          .set({ completed: input.completed })
          .where(eq(todo.id, input.id))
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: updated };
      });
    }),
  delete: protectedProcedure
    .input(todoDeleteSchema)
    .mutation(async ({ input }) => {
      return await db.transaction(async (tx) => {
        const [deleted] = await tx
          .delete(todo)
          .where(eq(todo.id, input.id))
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: deleted };
      });
    }),
});
