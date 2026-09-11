import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { hasMapWriteAccess, resolveMapAccessRole } from '@/db/access';
import {
  asset,
  map,
  mapChunk,
  mapChunkColumnsWithoutMapId,
  mapColumns,
  mapMember,
} from '@/db/schema';
import { getSizeDimensions } from '@/db/schemas/map/size/validation';
import { mapInsertSchema } from '@/db/schemas/map/validation';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import {
  type MapTableSortColumn,
  mapListInputSchema,
} from '@/utils/schemas/browsing';

import { protectedProcedure, router } from '../init';

async function getBackgroundUrl(
  backgroundAssetId: string | null | undefined
): Promise<string | undefined> {
  if (!backgroundAssetId) return undefined;
  const [backgroundAsset] = await db
    .select()
    .from(asset)
    .where(eq(asset.id, backgroundAssetId))
    .limit(1);
  const key = backgroundAsset ? getS3Key(backgroundAsset.url) : null;
  return key ? getPresignedUrl(key) : undefined;
}

const sortableMapColumns = {
  id: map.id,
  name: map.name,
  width: map.width,
  height: map.height,
  chunkSize: map.chunkSize,
  public: map.public,
  createdAt: map.createdAt,
  updatedAt: map.updatedAt,
} satisfies Record<MapTableSortColumn, (typeof map)[MapTableSortColumn]>;

export const mapRouter = router({
  list: protectedProcedure
    .input(mapListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;
      const accessibleMaps = or(
        eq(map.public, true),
        eq(map.ownerId, auth.user.id)
      );
      const where = and(
        accessibleMaps,
        trimmedSearch
          ? or(ilike(map.name, searchPattern), ilike(map.id, searchPattern))
          : undefined
      );
      const orderBy = input.sorting.map((sortingRule) => {
        const column = sortableMapColumns[sortingRule.id];
        return sortingRule.desc ? desc(column) : asc(column);
      });

      orderBy.push(desc(map.updatedAt), asc(map.id));

      const [[total], data] = await Promise.all([
        db.select({ totalRowCount: count() }).from(map).where(where),
        db
          .select()
          .from(map)
          .where(where)
          .orderBy(...orderBy)
          .limit(input.limit)
          .offset(cursor),
      ]);

      const totalRowCount = Number(total?.totalRowCount ?? 0);
      const nextCursor =
        cursor + data.length < totalRowCount ? cursor + data.length : undefined;

      return {
        data,
        nextCursor,
        meta: {
          totalRowCount,
        },
      };
    }),
  getMapById: protectedProcedure
    .input(z.string().nullish())
    .query(async ({ input, ctx: { auth, i18n } }) => {
      if (!input) {
        return;
      }
      const [selectedMap] = await db
        .select({ mapData: mapColumns, memberRole: mapMember.role })
        .from(map)
        .leftJoin(
          mapMember,
          and(eq(mapMember.mapId, map.id), eq(mapMember.userId, auth.user.id))
        )
        .where(eq(map.id, input))
        .limit(1);

      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }

      const accessRole = resolveMapAccessRole(
        { ...selectedMap.mapData, memberRole: selectedMap.memberRole },
        auth.user.id
      );
      if (!accessRole) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You do not have access to this map`),
        });
      }

      const mapChunks = await db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .where(eq(mapChunk.mapId, input));
      const backgroundUrl = await getBackgroundUrl(
        selectedMap.mapData.backgroundAssetId
      );
      return {
        ...selectedMap.mapData,
        accessRole,
        backgroundUrl,
        chunks: mapChunks,
      };
    }),
  setBackground: protectedProcedure
    .input(
      z.object({
        mapId: z.string().min(1),
        assetId: z.string().min(1).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!(await hasMapWriteAccess(input.mapId, ctx.auth.user.id))) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: ctx.i18n.t(
            msg`You do not have permission to modify this map`
          ),
        });
      }

      let assetId: string | null = null;
      if (input.assetId) {
        const [imageAsset] = await db
          .select()
          .from(asset)
          .where(eq(asset.id, input.assetId))
          .limit(1);
        if (
          !imageAsset ||
          imageAsset.type !== 'image' ||
          imageAsset.createdBy !== ctx.auth.user.id
        ) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: ctx.i18n.t(msg`Image asset not found`),
          });
        }
        assetId = imageAsset.id;
      }

      const [updated] = await db
        .update(map)
        .set({ backgroundAssetId: assetId })
        .where(eq(map.id, input.mapId))
        .returning({ id: map.id });
      if (!updated) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Map not found`),
        });
      }
      return updated.id;
    }),
  insert: protectedProcedure
    .input(mapInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const { chunkSize, height, width } = getSizeDimensions(input.size);
      const [created] = await db
        .insert(map)
        .values({
          name: input.name,
          ownerId: ctx.auth.user.id,
          width,
          height,
          chunkSize,
        })
        .returning({ id: map.id });
      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: ctx.i18n.t(msg`Failed to create map ${input.name}`),
        });
      }
      return created.id;
    }),
});
