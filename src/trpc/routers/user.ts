import { and, asc, ilike, inArray, ne, or } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { user } from '@/db/schema';

import { protectedProcedure, router } from '../init';

export const userRouter = router({
  search: protectedProcedure
    .input(
      z.object({
        limit: z.number().int().positive().max(100).default(20),
        search: z.string().max(100).default(''),
      })
    )
    .query(async ({ ctx: { auth }, input }) => {
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;

      return db
        .select({
          id: user.id,
          name: user.name,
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
    .input(z.object({ ids: z.array(z.ulid()) }))
    .query(async ({ input }) => {
      return db
        .select({
          id: user.id,
          name: user.name,
        })
        .from(user)
        .where(inArray(user.id, input.ids));
    }),
});
