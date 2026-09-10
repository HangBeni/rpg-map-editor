import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { asset } from '@/db/schema';
import { getPresignedUrl, getS3Key } from '@/storage/minio';

import { protectedProcedure, router } from '../init';

export const assetRouter = router({
  getUrl: protectedProcedure
    .input(z.object({ id: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, input.id))
        .limit(1);
      if (!row) {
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
