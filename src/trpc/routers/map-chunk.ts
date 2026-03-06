import { and, asc, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import {
  mapChunk,
  mapChunkDeleteSchema,
  mapChunkListSchema,
  mapChunkUpsertSchema,
} from '@/db/schema';
import { protectedProcedure, router } from '@/trpc/init';
import { assertMapAccess, getCurrentTxid } from '@/trpc/routers/_shared';

export const mapChunkRouter = router({
  list: protectedProcedure
    .input(mapChunkListSchema)
    .query(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.query.mapChunk.findMany({
        where: (table, { eq }) => eq(table.mapId, input.mapId),
        orderBy: [
          asc(mapChunk.chunkX),
          asc(mapChunk.chunkY),
          asc(mapChunk.layer),
        ],
      });
    }),
  upsert: protectedProcedure
    .input(mapChunkUpsertSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [saved] = await tx
          .insert(mapChunk)
          .values({
            mapId: input.mapId,
            chunkX: input.chunkX,
            chunkY: input.chunkY,
            layer: input.layer,
            tiles: input.tiles,
            version: input.version ?? 1,
          })
          .onConflictDoUpdate({
            target: [
              mapChunk.mapId,
              mapChunk.chunkX,
              mapChunk.chunkY,
              mapChunk.layer,
            ],
            set: {
              tiles: input.tiles,
              version: input.version ?? sql`${mapChunk.version} + 1`,
            },
          })
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: saved };
      });
    }),
  delete: protectedProcedure
    .input(mapChunkDeleteSchema)
    .mutation(async ({ input, ctx }) => {
      await assertMapAccess(input.mapId, ctx.auth.user.id);

      return await db.transaction(async (tx) => {
        const [deleted] = await tx
          .delete(mapChunk)
          .where(
            and(
              eq(mapChunk.mapId, input.mapId),
              eq(mapChunk.chunkX, input.chunkX),
              eq(mapChunk.chunkY, input.chunkY),
              eq(mapChunk.layer, input.layer)
            )
          )
          .returning();

        const txid = await getCurrentTxid(tx);
        return { txid, row: deleted };
      });
    }),
});
