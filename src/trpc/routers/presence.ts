import { TRPCError } from '@trpc/server';
import z from 'zod';

import { getMapAccessRole } from '@/db/access';
import {
  leavePresence,
  listPresence,
  pingPresence,
  presenceChanges,
} from '@/server/presence';

import { protectedProcedure, router } from '../init';

const input = z.object({ mapId: z.string().min(1) });
const sessionInput = input.extend({ sessionId: z.string().uuid() });

async function requireMap(mapId: string, userId: string) {
  if (!(await getMapAccessRole(mapId, userId))) {
    throw new TRPCError({ code: 'FORBIDDEN' });
  }
}

export const presenceRouter = router({
  ping: protectedProcedure
    .input(sessionInput)
    .mutation(async ({ ctx, input }) => {
      await requireMap(input.mapId, ctx.auth.user.id);
      pingPresence(input.mapId, input.sessionId, ctx.auth.user.id);
    }),
  leave: protectedProcedure.input(sessionInput).mutation(({ ctx, input }) => {
    leavePresence(input.mapId, input.sessionId, ctx.auth.user.id);
  }),
  listen: protectedProcedure.input(input).subscription(async function* ({
    ctx,
    input,
    signal,
  }) {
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
