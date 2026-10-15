import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { eq, and } from 'drizzle-orm';

import { db } from '@/db';
import { hasMapWriteAccess } from '@/db/access';
import { map, mapChunk, mapBuildPlan } from '@/db/schema';
import {
  buildPlanInputSchema,
  saveBuildPlanSchema,
  suggestBuildPlanSchema,
} from '@/db/schemas/map-build-plan/validation';
import { withMapSessionActivity } from '@/db/session-cleanup';
import { publishCollectionChange } from '@/server/collection-sync';
import { suggestBuildRegions } from '@/server/suggest-build-regions';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';
import { getTileAssetUrls } from './map-read';

export const billOfMaterialsRouter = router({
  get: protectedProcedure
    .input(buildPlanInputSchema)
    .query(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      const [plan] = await db
        .select()
        .from(mapBuildPlan)
        .where(eq(mapBuildPlan.mapId, input.mapId));
      return (
        plan ?? {
          mapId: input.mapId,
          version: 0,
          scale: null,
          regions: [],
        }
      );
    }),
  preview: protectedProcedure
    .input(buildPlanInputSchema)
    .query(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      const chunks = await db
        .select()
        .from(mapChunk)
        .where(eq(mapChunk.mapId, input.mapId));
      if (
        chunks.reduce((sum, c) => sum + Object.keys(c.tiles).length, 0) > 100000
      )
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(msg`Map exceeds the preview limit.`),
        });
      return { chunks, tileAssetUrls: await getTileAssetUrls(chunks) };
    }),
  save: protectedProcedure
    .input(saveBuildPlanSchema)
    .mutation(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      const saved = await withMapSessionActivity(input.mapId, async (tx) => {
        await tx
          .select({ id: map.id })
          .from(map)
          .where(eq(map.id, input.mapId))
          .for('update');
        if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
          throw new TRPCError({ code: 'FORBIDDEN' });
        const [previous] = await tx
          .select()
          .from(mapBuildPlan)
          .where(eq(mapBuildPlan.mapId, input.mapId));
        if ((previous?.version ?? 0) !== input.expectedVersion)
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(
              msg`Build plan changed. Reopen the dialog to review the latest version.`
            ),
          });
        const values = {
          scale: input.scale,
          regions: input.regions,
          version: input.expectedVersion + 1,
        };
        const [row] = previous
          ? await tx
              .update(mapBuildPlan)
              .set(values)
              .where(
                and(
                  eq(mapBuildPlan.mapId, input.mapId),
                  eq(mapBuildPlan.version, input.expectedVersion)
                )
              )
              .returning()
          : await tx
              .insert(mapBuildPlan)
              .values({ mapId: input.mapId, ...values })
              .returning();
        return row!;
      });
      publishCollectionChange(RefetchChannel.mapBuildPlan(input.mapId));
      return saved;
    }),
  suggest: protectedProcedure
    .input(suggestBuildPlanSchema)
    .query(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      return db.transaction(
        async (tx) => {
          const [selected] = await tx
            .select()
            .from(map)
            .where(eq(map.id, input.mapId));
          if (!selected) throw new TRPCError({ code: 'NOT_FOUND' });
          const chunks = await tx
            .select()
            .from(mapChunk)
            .where(eq(mapChunk.mapId, input.mapId));
          return suggestBuildRegions(chunks, selected, ctx.i18n);
        },
        { isolationLevel: 'repeatable read' }
      );
    }),
});
