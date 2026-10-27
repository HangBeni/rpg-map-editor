import { APIError, type BetterAuthOptions } from 'better-auth';

export const usernameSessionHooks = {
  create: {
    before: async (session, context) => {
      if (context?.path !== '/sign-in/username') return;

      // Check after password verification, before a session or cookie is issued.
      const user = await context.context.adapter.findOne<{
        username: string | null;
        displayUsername: string | null;
      }>({
        model: 'user',
        where: [{ field: 'id', value: session.userId }],
      });
      if (
        !user ||
        context.body.username !== (user.displayUsername ?? user.username)
      ) {
        throw new APIError('UNAUTHORIZED', {
          code: 'INVALID_USERNAME_OR_PASSWORD',
          message: 'Invalid username or password',
        });
      }
    },
  },
} satisfies NonNullable<BetterAuthOptions['databaseHooks']>['session'];
