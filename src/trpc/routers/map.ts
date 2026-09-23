import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import {
  getMapAccessRole,
  hasMapWriteAccess,
  resolveMapAccessRole,
} from '@/db/access';
import {
  asset,
  map,
  mapChunk,
  mapChunkColumnsWithoutMapId,
  mapColumns,
  mapMember,
  user,
} from '@/db/schema';
import { getSizeDimensions } from '@/db/schemas/map/size/validation';
import { mapInsertSchema } from '@/db/schemas/map/validation';
import { broadcastRefetch } from '@/server/refetch-bus';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { RefetchChannel } from '@/utils/refetch-channels';
import {
  type MapTableSortColumn,
  mapListInputSchema,
} from '@/utils/schemas/browsing';

import { adminProcedure, protectedProcedure, router } from '../init';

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
  getMapSharing: adminProcedure.query(async () => {
    const mapsWithSharedUsers = await db
      .select({
        mapId: map.id,
        mapName: map.name,
        sharedUserCount: count(mapMember.userId),
      })
      .from(map)
      .leftJoin(mapMember, eq(mapMember.mapId, map.id))
      .groupBy(map.id)
      .having(sql`count(${mapMember.userId}) > 0`)
      .orderBy(desc(sql`count(${mapMember.userId})`));

    return mapsWithSharedUsers;
  }),
  list: protectedProcedure
    .input(mapListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;
      // A map is visible if it is public, owned by the user, or shared with
      // them (a map_member row). The member join is 1:1 (map_member has a
      // (map_id, user_id) PK), so it never inflates the row count.
      const memberJoin = and(
        eq(mapMember.mapId, map.id),
        eq(mapMember.userId, auth.user.id)
      );
      const accessibleMaps = or(
        eq(map.public, true),
        eq(map.ownerId, auth.user.id),
        isNotNull(mapMember.userId)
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
        db
          .select({ totalRowCount: count() })
          .from(map)
          .leftJoin(mapMember, memberJoin)
          .where(where),
        db
          .select(mapColumns)
          .from(map)
          .leftJoin(mapMember, memberJoin)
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
  sharedWith: protectedProcedure
    .input(z.string().min(1))
    .query(async ({ ctx: { auth, i18n }, input }) => {
      const accessRole = await getMapAccessRole(input, auth.user.id);
      if (!accessRole) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You do not have access to this map`),
        });
      }

      const [selectedMap] = await db
        .select({ ownerId: map.ownerId })
        .from(map)
        .where(eq(map.id, input))
        .limit(1);
      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }

      const [owner] = await db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(eq(user.id, selectedMap.ownerId))
        .limit(1);

      const members = await db
        .select({
          id: user.id,
          name: user.name,
          role: mapMember.role,
        })
        .from(mapMember)
        .innerJoin(user, eq(mapMember.userId, user.id))
        .where(
          and(
            eq(mapMember.mapId, input),
            ne(mapMember.userId, selectedMap.ownerId)
          )
        )
        .orderBy(asc(user.name));

      return [
        ...(owner
          ? [{ id: owner.id, name: owner.name, role: 'owner' as const }]
          : []),
        ...members,
      ];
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
      }
      const [updated] = await db
        .update(map)
        .set({ backgroundAssetId: input.assetId ?? null })
        .where(eq(map.id, input.mapId))
        .returning({ id: map.id });
      if (!updated) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Map not found`),
        });
      }
      broadcastRefetch(RefetchChannel.mapDetails(input.mapId));
      broadcastRefetch(RefetchChannel.mapList);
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
      broadcastRefetch(RefetchChannel.mapList);
      return created.id;
    }),
  share: protectedProcedure
    .input(
      z.object({
        mapId: z.string().min(1),
        role: z.enum(['viewer', 'player', 'gm']).default('viewer'),
        userIds: z.array(z.string().min(1)).min(1).max(100),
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

      const [selectedMap] = await db
        .select({ id: map.id, ownerId: map.ownerId })
        .from(map)
        .where(eq(map.id, input.mapId))
        .limit(1);
      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Map not found`),
        });
      }

      const targetUserIds = [
        ...new Set(
          input.userIds.filter((userId) => userId !== selectedMap.ownerId)
        ),
      ];
      if (targetUserIds.length === 0) {
        return { sharedCount: 0 };
      }

      await db
        .insert(mapMember)
        .values(
          targetUserIds.map((userId) => ({
            mapId: input.mapId,
            role: input.role,
            userId,
          }))
        )
        // Re-sharing with an existing member applies the latest role (upsert
        // on the (map_id, user_id) PK). Only `role` is updated, so the
        // original `joined_at` is preserved.
        .onConflictDoUpdate({
          target: [mapMember.mapId, mapMember.userId],
          set: { role: input.role },
        });

      // Notify all connected clients that the sharing list changed.
      broadcastRefetch(RefetchChannel.mapSharedWith);
      broadcastRefetch(RefetchChannel.mapList);
      broadcastRefetch(RefetchChannel.mapDetails(input.mapId));
      broadcastRefetch(RefetchChannel.mapTokens(input.mapId));
      broadcastRefetch(RefetchChannel.mapNotes(input.mapId));

      return { sharedCount: targetUserIds.length };
    }),
});
