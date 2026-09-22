import { msg } from '@lingui/core/macro';
import { initTRPC, TRPCError } from '@trpc/server';
import type { FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch';
import { isAfter } from 'date-fns';
import superjson from 'superjson';
import z, { ZodError } from 'zod/v4';

import { auth } from '@/auth';
import type { Role } from '@/db/schemas/auth/validation';
import { getI18n } from '@/utils/lingui/i18n.server';

export const createContext = async (opts: FetchCreateContextFnOptions) => {
  const session = await auth.api.getSession({ headers: opts.req.headers });
  const i18n = getI18n(opts.req);
  return { auth: session, i18n };
};

export const { router, procedure, middleware } = initTRPC
  .context<typeof createContext>()
  .create({
    transformer: superjson,
    errorFormatter({ shape, error }) {
      return {
        ...shape,
        data: {
          ...shape.data,
          zodError:
            error.cause instanceof ZodError
              ? z.treeifyError(error.cause)
              : null,
        },
      };
    },
  });

const isProtected = middleware(({ next, ctx }) => {
  if (!ctx.auth || isAfter(new Date(), ctx.auth.session.expiresAt)) {
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  }
  return next({ ctx: { ...ctx, auth: ctx.auth } });
});

const hasRole = (roles: Role[]) =>
  middleware(async ({ next, ctx }) => {
    if (!roles.some((role) => role === ctx.auth?.user.role)) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: ctx.i18n.t(
          msg`You are not authorized to access this resource`
        ),
      });
    }
    return next({ ctx: { ...ctx, auth: ctx.auth } });
  });

export const protectedProcedure = procedure.use(isProtected);
export const adminProcedure = protectedProcedure.use(hasRole(['admin']));
