import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { asset } from '@/db/schema';
import { getPresignedUrl, getS3Key, removeObject } from '@/storage/minio';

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
    .input(z.object({ id: z.string().min(1) }))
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
      const key = getS3Key(row.url);
      if (key) {
        await removeObject(key).catch(() => undefined);
      }
      await db.delete(asset).where(eq(asset.id, input.id));
      return input.id;
    }),
  getUrl: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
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
