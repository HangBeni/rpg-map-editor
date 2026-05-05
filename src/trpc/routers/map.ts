import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { map, mapChunk, mapChunkColumnsWithoutMapId } from '@/db/schema';
import { getSizeDimensions } from '@/db/schemas/map/size/validation';
import { mapUpsertSchema } from '@/db/schemas/map/validation';

import { protectedProcedure, router } from '../init';

export const mapRouter = router({
  getMapById: protectedProcedure
    .input(z.string().nullish())
    .query(async ({ input, ctx: { i18n } }) => {
      if (!input) {
        return;
      }
      const [selectedMap] = await db
        .select()
        .from(map)
        .where(eq(map.id, input));

      const mapChunks = await db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .where(eq(mapChunk.mapId, input));

      if (selectedMap) {
        return { ...selectedMap, chunks: mapChunks };
      }

      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }
    }),
  insert: protectedProcedure
    .input(mapUpsertSchema)
    .mutation(async ({ input, ctx }) => {
      const { chunkSize, height, width } = getSizeDimensions(input.size);
      const [modified] = await db
        .insert(map)
        .values({
          id: input.id,
          name: input.name,
          ownerId: ctx.auth.user.id,
          width,
          height,
          chunkSize,
        })
        .onConflictDoUpdate({
          target: map.id,
          set: {
            name: input.name,
            width,
            height,
            chunkSize,
          },
        })
        .returning({ id: map.id });
      if (!modified) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: ctx.i18n.t(
            msg`Failed to insert or update the map, ${input.id ? `${input.name} - ${input.id}` : `new map ${input.name}`}`
          ),
        });
      }
      return modified.id;
    }),
});
