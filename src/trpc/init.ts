import { initTRPC, TRPCError } from '@trpc/server';
import type { FetchCreateContextFnOptions } from '@trpc/server/adapters/fetch';
import { isAfter } from 'date-fns';
import superjson from 'superjson';
import type { OpenApiMeta } from 'trpc-to-openapi';
import z, { ZodError } from 'zod/v4';

import { auth } from '@/auth';
import { getI18n } from '@/utils/lingui/i18n.server';

export const createContext = async (opts: FetchCreateContextFnOptions) => {
  const session = await auth.api.getSession({ headers: opts.req.headers });
  const i18n = getI18n(opts.req);
  return { auth: session, i18n };
};

export const createWsContext = async (request: Request) => {
  const session = await auth.api.getSession({
    headers: request.headers,
    query: { disableCookieCache: true, disableRefresh: true },
  });
  return { auth: session, i18n: getI18n(request) };
};

const trpc = initTRPC
  .meta<OpenApiMeta>()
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

export const { router, procedure, middleware, mergeRouters } = trpc;

const isProtected = middleware(({ next, ctx }) => {
  if (!ctx.auth || isAfter(new Date(), ctx.auth.session.expiresAt)) {
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  }
  return next({ ctx: { ...ctx, auth: ctx.auth } });
});

export const protectedProcedure = procedure.use(isProtected);
