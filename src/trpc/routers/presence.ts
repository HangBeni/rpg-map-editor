import { TRPCError } from '@trpc/server';

import { getMapAccessRole } from '@/db/access';
import {
  leavePresence,
  listPresence,
  pingPresence,
  presenceChanges,
} from '@/server/presence';
import {
  presenceMapInputSchema,
  presenceSessionInputSchema,
} from '@/utils/schemas/presence/validation';

import { protectedProcedure, router } from '../init';

async function requireMap(mapId: string, userId: string) {
  if (!(await getMapAccessRole(mapId, userId))) {
    throw new TRPCError({ code: 'FORBIDDEN' });
  }
}

export const presenceRouter = router({
  ping: protectedProcedure
    .input(presenceSessionInputSchema)
    .mutation(async ({ ctx, input }) => {
      await requireMap(input.mapId, ctx.auth.user.id);
      pingPresence(input.mapId, input.sessionId, ctx.auth.user.id);
    }),
  leave: protectedProcedure
    .input(presenceSessionInputSchema)
    .mutation(({ ctx, input }) => {
      leavePresence(input.mapId, input.sessionId, ctx.auth.user.id);
    }),
  listen: protectedProcedure
    .input(presenceMapInputSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      await requireMap(input.mapId, ctx.auth.user.id);
      const events = presenceChanges(input.mapId, signal);
      yield listPresence(input.mapId);
      try {
        for await (const { channel } of events) {
          if (channel !== `presence:${input.mapId}`) continue;
          await requireMap(input.mapId, ctx.auth.user.id);
          yield listPresence(input.mapId);
        }
      } catch (error) {
        if (!signal?.aborted) throw error;
      }
    }),
});
