import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, ilike, inArray, ne, or } from 'drizzle-orm';
import { z } from 'zod';

import { db } from '@/db';
import { user } from '@/db/schema';
import {
  updateNameSchema,
  updateUsernameSchema,
  userGetByIdsInputSchema,
  userSearchInputSchema,
} from '@/db/schemas/auth/validation';

import { protectedProcedure, router } from '../init';

export const userRouter = router({
  updateUsername: protectedProcedure
    .input(updateUsernameSchema)
    .mutation(async ({ ctx, input }) => {
      const [taken] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.username, input.username));
      if (taken && taken.id !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: ctx.i18n.t(msg`That username is already taken`),
        });
      }
      await db
        .update(user)
        .set({ username: input.username })
        .where(eq(user.id, ctx.auth.user.id));
      return { username: input.username };
    }),
  usernameAvailability: protectedProcedure
    .input(updateUsernameSchema)
    .query(async ({ ctx, input }) => {
      const [taken] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.username, input.username));
      return { available: !taken || taken.id === ctx.auth.user.id };
    }),
  updateShowName: protectedProcedure
    .input(z.boolean())
    .mutation(async ({ ctx, input }) => {
      await db
        .update(user)
        .set({ showName: input })
        .where(eq(user.id, ctx.auth.user.id));
      return { showName: input };
    }),
  updateName: protectedProcedure
    .input(updateNameSchema)
    .mutation(async ({ ctx, input }) => {
      // The display name is not unique, so no availability check is needed.
      await db
        .update(user)
        .set({ name: input.name })
        .where(eq(user.id, ctx.auth.user.id));
      return { name: input.name };
    }),
  search: protectedProcedure
    .input(userSearchInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;

      return db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          showName: user.showName,
        })
        .from(user)
        .where(
          and(
            ne(user.id, auth.user.id),
            trimmedSearch
              ? or(
                  ilike(user.name, searchPattern),
                  ilike(user.email, searchPattern)
                )
              : undefined
          )
        )
        .orderBy(asc(user.name))
        .limit(input.limit);
    }),
  getByIds: protectedProcedure
    .input(userGetByIdsInputSchema)
    .query(async ({ input }) => {
      return db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          showName: user.showName,
        })
        .from(user)
        .where(inArray(user.id, input.ids));
    }),
});
