import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';

import { hasMapWriteAccess } from '@/db/access';
import { map, mapFogGroup } from '@/db/schema';
import {
  fogGroupVersionSchema,
  revealFogGroupSchema,
  saveFogGroupSchema,
} from '@/db/schemas/map-fog-group/validation';
import { withMapSessionActivity } from '@/db/session-cleanup';
import { publishCollectionChange } from '@/server/collection-sync';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

function refreshFog(mapId: string) {
  publishCollectionChange(RefetchChannel.mapDetails(mapId));
  publishCollectionChange(RefetchChannel.mapList);
  // Visibility changes can add/remove multiple tokens and their template references.
  publishCollectionChange(RefetchChannel.mapTokens(mapId));
}

export const mapFogRouter = router({
  saveFogGroup: protectedProcedure
    .input(saveFogGroupSchema)
    .mutation(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      const saved = await withMapSessionActivity(input.mapId, async (tx) => {
        const [row] = input.id
          ? await tx
              .update(mapFogGroup)
              .set({
                name: input.name,
                tiles: input.tiles,
                version: sql`${mapFogGroup.version} + 1`,
              })
              .where(
                and(
                  eq(mapFogGroup.id, input.id),
                  eq(mapFogGroup.mapId, input.mapId),
                  eq(mapFogGroup.version, input.expectedVersion!)
                )
              )
              .returning()
          : await tx
              .insert(mapFogGroup)
              .values({
                mapId: input.mapId,
                name: input.name,
                tiles: input.tiles,
              })
              .returning();
        if (!row)
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(
              msg`This fog group changed. Cancel your edit and select it again.`
            ),
          });
        await tx
          .update(map)
          .set({ updatedAt: new Date() })
          .where(eq(map.id, input.mapId));
        return row;
      });
      refreshFog(input.mapId);
      return saved;
    }),
  revealFogGroup: protectedProcedure
    .input(revealFogGroupSchema)
    .mutation(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      const saved = await withMapSessionActivity(input.mapId, async (tx) => {
        const [row] = await tx
          .update(mapFogGroup)
          .set({
            revealed: input.revealed,
            version: sql`${mapFogGroup.version} + 1`,
          })
          .where(
            and(
              eq(mapFogGroup.id, input.id),
              eq(mapFogGroup.mapId, input.mapId),
              eq(mapFogGroup.version, input.expectedVersion)
            )
          )
          .returning();
        if (!row)
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(msg`This fog group changed. Try again.`),
          });
        await tx
          .update(map)
          .set({ updatedAt: new Date() })
          .where(eq(map.id, input.mapId));
        return row;
      });
      refreshFog(input.mapId);
      return saved;
    }),
  deleteFogGroup: protectedProcedure
    .input(fogGroupVersionSchema)
    .mutation(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      await withMapSessionActivity(input.mapId, async (tx) => {
        const [row] = await tx
          .delete(mapFogGroup)
          .where(
            and(
              eq(mapFogGroup.id, input.id),
              eq(mapFogGroup.mapId, input.mapId),
              eq(mapFogGroup.version, input.expectedVersion)
            )
          )
          .returning({ id: mapFogGroup.id });
        if (!row)
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(msg`This fog group changed. Try again.`),
          });
        await tx
          .update(map)
          .set({ updatedAt: new Date() })
          .where(eq(map.id, input.mapId));
      });
      refreshFog(input.mapId);
    }),
});
