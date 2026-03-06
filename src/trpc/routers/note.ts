import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';

import { db } from '@/db';
import {
  note,
  noteDeleteSchema,
  noteInsertSchema,
  noteListSchema,
  noteUpdateSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess } from '@/trpc/routers/_shared';

export const noteRouter = router({
  list: protectedProcedure
    .input(noteListSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.query.note.findMany({
        where: (table, { eq }) => eq(table.mapId, input.mapId),
        orderBy: [asc(note.createdAt)],
      });
    }),
  post: protectedProcedure
    .input(noteInsertSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      const [created] = await db
        .insert(note)
        .values({
          id: input.id,
          mapId: input.mapId,
          ownerId: ctx.auth.user.id,
          visibility: input.visibility ?? 'gm_only',
          visibilityRules: input.visibilityRules ?? {},
          content: input.content ?? {},
          posX: input.posX ?? 0,
          posY: input.posY ?? 0,
        })
        .returning();

      return created;
    }),
  update: protectedProcedure
    .input(noteUpdateSchema)
    .mutation(async ({ input, ctx }) => {
      const current = await db.query.note.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!current) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Note not found' });
      }

      await assertMapAccess(current.mapId, ctx.auth.user.id);

      if (current.ownerId !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the note owner can update it',
        });
      }

      const [updated] = await db
        .update(note)
        .set({
          visibility: input.visibility,
          visibilityRules: input.visibilityRules,
          content: input.content,
          posX: input.posX,
          posY: input.posY,
        })
        .where(and(eq(note.id, input.id), eq(note.ownerId, ctx.auth.user.id)))
        .returning();

      return updated;
    }),
  delete: protectedProcedure
    .input(noteDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      const current = await db.query.note.findFirst({
        where: (table, { eq }) => eq(table.id, input.id),
      });

      if (!current) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Note not found' });
      }

      await assertMapAccess(current.mapId, ctx.auth.user.id);

      if (current.ownerId !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: 'Only the note owner can delete it',
        });
      }

      const [deleted] = await db
        .delete(note)
        .where(and(eq(note.id, input.id), eq(note.ownerId, ctx.auth.user.id)))
        .returning();

      return deleted;
    }),
});
