import { and, asc, inArray, ne } from 'drizzle-orm';

import { db } from '@/db';
import { user } from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';

const DEMO_SHARE_TARGET_EMAILS = ['admin@justsapit.hu', 'user@justsapit.hu'];

export const userRouter = router({
  shareTargets: protectedProcedure.query(async ({ ctx }) => {
    return await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      })
      .from(user)
      .where(
        and(
          inArray(user.email, DEMO_SHARE_TARGET_EMAILS),
          ne(user.id, ctx.auth.user.id)
        )
      )
      .orderBy(asc(user.name), asc(user.email));
  }),
});
