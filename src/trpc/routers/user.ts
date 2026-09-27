import { and, asc, ilike, inArray, ne, or } from 'drizzle-orm';

import { db } from '@/db';
import { user } from '@/db/schema';
import {
  userGetByIdsInputSchema,
  userSearchInputSchema,
} from '@/db/schemas/auth/validation';

import { protectedProcedure, router } from '../init';

export const userRouter = router({
  search: protectedProcedure
    .input(userSearchInputSchema)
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
    .input(userGetByIdsInputSchema)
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
