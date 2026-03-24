import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { map, mapChunk, mapChunkColumnsWithoutMapId } from '@/db/schema';

import { protectedProcedure, router } from '../init';

export const mapRouter = router({
  getMapById: protectedProcedure
    .input(z.string().nullish())
    .query(async ({ input }) => {
      if (!input) {
        return;
      }
      const [selectedMap] = await db
        .select()
        .from(map)
        .where(eq(map.id, input));
      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `Map with id ${input} not found`,
        });
      }
      const chunks = await db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .where(eq(mapChunk.mapId, input));

      return { ...selectedMap, chunks };
    }),
});
