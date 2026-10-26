import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';

import { db } from '@/db';
import { asset } from '@/db/schema';
import { assetDeleteSchema } from '@/db/schemas/asset/validation';
import {
  isAssetReferenced,
  removeStoredObject,
} from '@/server/asset-lifecycle';
import { getPresignedUrl, getS3Key } from '@/storage/minio';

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
      rows
        .filter((row) => !getS3Key(row.url)?.startsWith('gm-helpers/'))
        .map(async (row) => {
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
      const key = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(asset)
          .where(eq(asset.id, input.id))
          .for('update');
        if (!row || row.createdBy !== ctx.auth.user.id) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: ctx.i18n.t(msg`Asset not found`),
          });
        }
        if (await isAssetReferenced(tx, input.id)) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(msg`This media is still in use`),
          });
        }
        await tx.delete(asset).where(eq(asset.id, input.id));
        return getS3Key(row.url);
      });
      if (key) await removeStoredObject(key);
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
