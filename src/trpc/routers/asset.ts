import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import { withMapBounds } from '@/db/map-bounds';
import { asset, map, tokenTemplate } from '@/db/schema';
import { assetDeleteSchema } from '@/db/schemas/asset/validation';
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key, removeObject } from '@/storage/minio';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

export const assetRouter = router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const rows = await db
      .select()
      .from(asset)
      .where(
        and(eq(asset.type, 'image'), eq(asset.createdBy, ctx.auth.user.id))
      )
      .orderBy(desc(asset.createdAt));

    return Promise.all(
      rows.map(async (row) => {
        const key = getS3Key(row.url);
        return {
          id: row.id,
          isDerived: key?.includes('_manipulation/') ?? false,
          mimeType: row.mimeType,
          previewUrl: key ? await getPresignedUrl(key) : null,
        };
      })
    );
  }),
  remove: protectedProcedure
    .input(assetDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, input.id))
        .limit(1);
      if (!row || row.createdBy !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Asset not found`),
        });
      }
      const [backgroundMaps, templates] = await Promise.all([
        db
          .select({ id: map.id })
          .from(map)
          .where(eq(map.backgroundAssetId, input.id)),
        db
          .select({ id: tokenTemplate.id })
          .from(tokenTemplate)
          .where(eq(tokenTemplate.iconAssetId, input.id))
          .limit(1),
      ]);
      const key = getS3Key(row.url);
      if (key) {
        await removeObject(key).catch(() => undefined);
      }
      await db.delete(asset).where(eq(asset.id, input.id));
      for (const backgroundMap of backgroundMaps) {
        await withMapBounds(backgroundMap.id, async () => undefined);
        publishCollectionChange(RefetchChannel.mapDetails(backgroundMap.id));
      }
      if (backgroundMaps.length > 0)
        publishCollectionChange(RefetchChannel.mapList);
      if (templates.length > 0) {
        publishCollectionChange(RefetchChannel.tokenTemplateList);
      }
      return input.id;
    }),
  getUrl: protectedProcedure
    .input(assetDeleteSchema)
    .query(async ({ ctx, input }) => {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, input.id))
        .limit(1);
      if (!row || row.createdBy !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Asset not found`),
        });
      }
      const key = getS3Key(row.url);
      if (!key) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(msg`This asset is not stored in object storage`),
        });
      }
      return { url: await getPresignedUrl(key) };
    }),
});
