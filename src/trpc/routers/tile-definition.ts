import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray } from 'drizzle-orm';

import { db } from '@/db';
import { asset, tileDefinition } from '@/db/schema';
import {
  tileDefinitionDeleteSchema,
  tileDefinitionInsertSchema,
  tileDefinitionUpdateSchema,
} from '@/db/schemas/tile-definition/validation';
import {
  removeStoredObject,
  removeUnusedComplexTileAsset,
} from '@/server/asset-lifecycle';
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

type TileDefinitionRow = typeof tileDefinition.$inferSelect;
type TileDefinitionWithPreview = Omit<TileDefinitionRow, 'complexLayout'> & {
  previewUrl: string | null;
  isComplex: boolean;
};

async function resolvePreviewUrls(
  rows: TileDefinitionRow[]
): Promise<TileDefinitionWithPreview[]> {
  const assetIds = [
    ...new Set(
      rows.map((row) => row.assetId).filter((id): id is string => !!id)
    ),
  ];
  const previewUrls = new Map<string, string>();
  if (assetIds.length > 0) {
    const assets = await db
      .select()
      .from(asset)
      .where(inArray(asset.id, assetIds));
    await Promise.all(
      assets.map(async (row) => {
        const key = getS3Key(row.url);
        if (key) previewUrls.set(row.id, await getPresignedUrl(key));
      })
    );
  }
  return rows.map(({ complexLayout, ...row }) => ({
    ...row,
    previewUrl: row.assetId ? (previewUrls.get(row.assetId) ?? null) : null,
    isComplex: !!complexLayout || row.width > 1 || row.height > 1,
  }));
}

async function withPreviewUrl(
  row: TileDefinitionRow
): Promise<TileDefinitionWithPreview> {
  const [withPreview] = await resolvePreviewUrls([row]);
  if (!withPreview) {
    throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
  }
  return withPreview;
}

export const tileDefinitionRouter = router({
  list: protectedProcedure.query(async ({ ctx: { auth } }) => {
    const rows = await db
      .select()
      .from(tileDefinition)
      .where(eq(tileDefinition.createdBy, auth.user.id))
      .orderBy(asc(tileDefinition.category), asc(tileDefinition.name));
    return resolvePreviewUrls(rows);
  }),
  create: protectedProcedure
    .input(tileDefinitionInsertSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      const [created] = await db
        .insert(tileDefinition)
        .values({
          name: input.name,
          character: input.character ?? null,
          assetId: input.assetId ?? null,
          category: input.category,
          color: input.color,
          createdBy: auth.user.id,
        })
        .returning();
      if (!created) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
      publishCollectionChange(RefetchChannel.tileLibrary);
      return withPreviewUrl(created);
    }),
  update: protectedProcedure
    .input(tileDefinitionUpdateSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      const [updated] = await db
        .update(tileDefinition)
        .set({
          name: input.name,
          character: input.character ?? null,
          assetId: input.assetId ?? null,
          category: input.category,
          color: input.color,
        })
        .where(
          and(
            eq(tileDefinition.id, input.id),
            eq(tileDefinition.createdBy, auth.user.id)
          )
        )
        .returning();
      if (!updated) throw new TRPCError({ code: 'NOT_FOUND' });
      publishCollectionChange(RefetchChannel.tileLibrary);
      return withPreviewUrl(updated);
    }),
  delete: protectedProcedure
    .input(tileDefinitionDeleteSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      const [deleted] = await db
        .delete(tileDefinition)
        .where(
          and(
            eq(tileDefinition.id, input.id),
            eq(tileDefinition.createdBy, auth.user.id)
          )
        )
        .returning({
          id: tileDefinition.id,
          assetId: tileDefinition.assetId,
          complexLayout: tileDefinition.complexLayout,
          width: tileDefinition.width,
          height: tileDefinition.height,
        });
      if (!deleted) throw new TRPCError({ code: 'NOT_FOUND' });
      await Promise.all(
        (deleted.complexLayout ?? []).map((layer) =>
          removeStoredObject(layer.key)
        )
      );
      if (deleted.complexLayout || deleted.width > 1 || deleted.height > 1)
        await removeUnusedComplexTileAsset(deleted.assetId);
      publishCollectionChange(RefetchChannel.tileLibrary);
      return deleted.id;
    }),
});
