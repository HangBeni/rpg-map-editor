import { and, asc, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  mapFogChunk,
  mapFogChunkDeleteSchema,
  mapFogChunkListSchema,
  mapFogChunkUpsertSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess, getCurrentTxid } from '@/trpc/routers/_shared';

export const mapFogChunkRouter = router({
  list: protectedProcedure
    .input(mapFogChunkListSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.query.mapFogChunk.findMany({
        where: (table, { eq }) => eq(table.mapId, input.mapId),
        orderBy: [asc(mapFogChunk.chunkX), asc(mapFogChunk.chunkY)],
      });
    }),
  upsert: protectedProcedure
    .input(mapFogChunkUpsertSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [saved] = await tx
          .insert(mapFogChunk)
          .values({
            mapId: input.mapId,
            chunkX: input.chunkX,
            chunkY: input.chunkY,
            state: input.state,
            version: input.version ?? 1,
          })
          .onConflictDoUpdate({
            target: [mapFogChunk.mapId, mapFogChunk.chunkX, mapFogChunk.chunkY],
            set: {
              state: input.state,
              version: input.version ?? sql`${mapFogChunk.version} + 1`,
            },
          })
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: saved };
      });
    }),
  delete: protectedProcedure
    .input(mapFogChunkDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [deleted] = await tx
          .delete(mapFogChunk)
          .where(
            and(
              eq(mapFogChunk.mapId, input.mapId),
              eq(mapFogChunk.chunkX, input.chunkX),
              eq(mapFogChunk.chunkY, input.chunkY)
            )
          )
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: deleted };
      });
    }),
});
