import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray } from 'drizzle-orm';

import { db } from '@/db';
import { hasMapWriteAccess } from '@/db/access';
import { asset, map, mapChunk, mapBuildPlan } from '@/db/schema';
import type { ModelAssetInfo } from '@/db/schemas/asset/validation';
import {
  buildPlanInputSchema,
  saveBuildPlanSchema,
  suggestBuildPlanSchema,
} from '@/db/schemas/map-build-plan/validation';
import { withMapSessionActivity } from '@/db/session-activity';
import { suggestBuildRegions } from '@/server/suggest-build-regions';
import { getPresignedUrl, getS3Key } from '@/storage/minio';

import { protectedProcedure, router } from '../init';
import { getTileAssetUrls } from './map-read';

async function getModelAssets(
  assetIds: string[]
): Promise<Record<string, ModelAssetInfo>> {
  const modelAssets: Record<string, ModelAssetInfo> = {};
  if (!assetIds.length) return modelAssets;
  const assets = await db
    .select()
    .from(asset)
    .where(inArray(asset.id, assetIds));
  for (const a of assets) {
    const key = getS3Key(a.url);
    if (!key) continue;
    modelAssets[a.id] = {
      id: a.id,
      url: await getPresignedUrl(key),
      mimeType: a.mimeType,
      width: a.width,
      depth: a.depth,
      height: a.height,
      fillsX: a.fillsX,
      fillsY: a.fillsY,
    };
  }
  return modelAssets;
}

export const billOfMaterialsRouter = router({
  get: protectedProcedure
    .meta({
      openapi: {
        tags: ['Bill of Materials'],
        method: 'GET',
        path: '/bill-of-materials/get',
      },
    })
    .input(buildPlanInputSchema)
    .query(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id)))
        throw new TRPCError({ code: 'FORBIDDEN' });
      const [row] = await db
        .select()
        .from(mapBuildPlan)
        .where(eq(mapBuildPlan.mapId, input.mapId));
      const plan = row ?? {
        mapId: input.mapId,
        version: 0,
        scale: 25,
        regions: [],
        pieces: [],
      };
      return {
        plan,
        modelAssets: await getModelAssets([
          ...new Set(plan.pieces.map((p) => p.assetId)),
        ]),
      };
    }),
  preview: protectedProcedure
    .meta({
      openapi: {
        tags: ['Bill of Materials'],
        method: 'GET',
        path: '/bill-of-materials/preview',
      },
    })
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
    .meta({
      openapi: {
        tags: ['Bill of Materials'],
        method: 'POST',
        path: '/bill-of-materials/save',
      },
    })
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
        const [existingPlan] = await tx
          .select()
          .from(mapBuildPlan)
          .where(eq(mapBuildPlan.mapId, input.mapId));
        const previousIds = new Set(
          existingPlan?.pieces.map((piece) => piece.assetId) ?? []
        );
        const assetIds = [
          ...new Set((input.pieces ?? []).map((p) => p.assetId)),
        ];
        if (assetIds.length) {
          const assets = await tx
            .select({
              id: asset.id,
              type: asset.type,
              createdBy: asset.createdBy,
            })
            .from(asset)
            .where(inArray(asset.id, assetIds));
          const valid = new Set(
            assets
              .filter(
                (a) =>
                  a.type === 'model' &&
                  (a.createdBy === ctx.auth.user.id || previousIds.has(a.id))
              )
              .map((a) => a.id)
          );
          if (assetIds.some((id) => !valid.has(id)))
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: ctx.i18n.t(
                msg`A piece references a missing or invalid model asset`
              ),
            });
        }
        if ((existingPlan?.version ?? 0) !== input.expectedVersion)
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(
              msg`Build plan changed. Reopen the dialog to review the latest version.`
            ),
          });
        const values = {
          scale: input.scale,
          regions: input.regions,
          pieces: input.pieces ?? [],
          version: input.expectedVersion + 1,
        };
        const [row] = existingPlan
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
      return saved;
    }),
  suggest: protectedProcedure
    .meta({
      openapi: {
        tags: ['Bill of Materials'],
        method: 'GET',
        path: '/bill-of-materials/suggest',
      },
    })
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
