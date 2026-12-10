import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray, isNotNull, or } from 'drizzle-orm';

import { db } from '@/db';
import {
  asset,
  tileDefinition,
  tileDefinitionColumns,
  tileShare,
  user,
} from '@/db/schema';
import {
  tileDefinitionDeleteSchema,
  tileDefinitionInsertSchema,
  tileDefinitionUpdateSchema,
  tileSetAccessInputSchema,
  tileShareInputSchema,
} from '@/db/schemas/tile-definition/validation';
import {
  removeStoredObject,
  removeUnusedComplexTileAsset,
} from '@/server/asset-lifecycle';
import { getPresignedUrl, getS3Key } from '@/storage/minio';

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

async function assertOwnedAsset(assetId: string | undefined, userId: string) {
  if (!assetId) return;
  const [owned] = await db
    .select({ id: asset.id })
    .from(asset)
    .where(and(eq(asset.id, assetId), eq(asset.createdBy, userId)));
  if (!owned) throw new TRPCError({ code: 'NOT_FOUND' });
}

export const tileDefinitionRouter = router({
  list: protectedProcedure
    .meta({
      openapi: {
        tags: ['Tile Definition'],
        method: 'GET',
        path: '/tile-definition/list',
      },
    })
    .query(async ({ ctx: { auth } }) => {
      const rows = await db
        .select(tileDefinitionColumns)
        .from(tileDefinition)
        .leftJoin(
          tileShare,
          and(
            eq(tileShare.tileId, tileDefinition.id),
            eq(tileShare.userId, auth.user.id)
          )
        )
        .where(
          or(
            eq(tileDefinition.createdBy, auth.user.id),
            isNotNull(tileShare.userId)
          )
        )
        .orderBy(asc(tileDefinition.category), asc(tileDefinition.name));
      return resolvePreviewUrls(rows);
    }),
  sharedWith: protectedProcedure
    .meta({
      openapi: {
        tags: ['Tile Definition'],
        method: 'GET',
        path: '/tile-definition/shared-with',
      },
    })
    .input(tileShareInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const [owned] = await db
        .select({ id: tileDefinition.id })
        .from(tileDefinition)
        .where(
          and(
            eq(tileDefinition.id, input.tileId),
            eq(tileDefinition.createdBy, auth.user.id)
          )
        );
      if (!owned) throw new TRPCError({ code: 'NOT_FOUND' });
      return db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
        })
        .from(tileShare)
        .innerJoin(user, eq(user.id, tileShare.userId))
        .where(eq(tileShare.tileId, input.tileId))
        .orderBy(asc(user.name));
    }),
  setAccess: protectedProcedure
    .meta({
      openapi: {
        tags: ['Tile Definition'],
        method: 'POST',
        path: '/tile-definition/set-access',
      },
    })
    .input(tileSetAccessInputSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      await db.transaction(async (tx) => {
        const [owned] = await tx
          .select({ id: tileDefinition.id })
          .from(tileDefinition)
          .where(
            and(
              eq(tileDefinition.id, input.tileId),
              eq(tileDefinition.createdBy, auth.user.id)
            )
          )
          .for('update');
        if (!owned) throw new TRPCError({ code: 'NOT_FOUND' });
        const userIds = [...new Set(input.userIds)];
        if (userIds.includes(auth.user.id))
          throw new TRPCError({ code: 'BAD_REQUEST' });
        if (userIds.length) {
          const recipients = await tx
            .select({ id: user.id })
            .from(user)
            .where(inArray(user.id, userIds));
          if (recipients.length !== userIds.length)
            throw new TRPCError({ code: 'NOT_FOUND' });
        }
        await tx.delete(tileShare).where(eq(tileShare.tileId, input.tileId));
        if (userIds.length) {
          await tx
            .insert(tileShare)
            .values(
              userIds.map((userId) => ({ tileId: input.tileId, userId }))
            );
        }
      });
    }),
  create: protectedProcedure
    .meta({
      openapi: {
        tags: ['Tile Definition'],
        method: 'POST',
        path: '/tile-definition/create',
      },
    })
    .input(tileDefinitionInsertSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      await assertOwnedAsset(input.assetId, auth.user.id);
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
      return withPreviewUrl(created);
    }),
  update: protectedProcedure
    .meta({
      openapi: {
        tags: ['Tile Definition'],
        method: 'POST',
        path: '/tile-definition/update',
      },
    })
    .input(tileDefinitionUpdateSchema)
    .mutation(async ({ ctx: { auth }, input }) => {
      await assertOwnedAsset(input.assetId, auth.user.id);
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
      return withPreviewUrl(updated);
    }),
  delete: protectedProcedure
    .meta({
      openapi: {
        tags: ['Tile Definition'],
        method: 'POST',
        path: '/tile-definition/delete',
      },
    })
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
      return deleted.id;
    }),
});
