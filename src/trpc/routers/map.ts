import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  lte,
  ilike,
  inArray,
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
import { withMapBounds } from '@/db/map-bounds';
import {
  asset,
  map,
  mapChunk,
  mapChunkColumnsWithoutMapId,
  mapColumns,
  mapMember,
  mapView,
  user,
} from '@/db/schema';
import { mapInsertSchema } from '@/db/schemas/map/validation';
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { DEFAULT_CHUNK_SIZE, MAX_CELL_COORDINATE } from '@/utils/map-grid';
import { RefetchChannel } from '@/utils/refetch-channels';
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
      // A map is visible if it is public, owned by the user, or shared with
      // them (a map_member row). The member join is 1:1 (map_member has a
      // (map_id, user_id) PK), so it never inflates the row count.
      const memberJoin = and(
        eq(mapMember.mapId, map.id),
        eq(mapMember.userId, auth.user.id)
      );
      const viewJoin = and(
        eq(mapView.mapId, map.id),
        eq(mapView.userId, auth.user.id)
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
          .select({
            ...mapColumns,
            isOwner: sql<boolean>`CASE WHEN ${map.ownerId} = ${auth.user.id} THEN TRUE ELSE FALSE END`,
            isUnread: sql<boolean>`CASE WHEN ${mapView.userId} IS NOT NULL THEN TRUE ELSE FALSE END`,
          })
          .from(map)
          .leftJoin(mapMember, memberJoin)
          .leftJoin(mapView, viewJoin)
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
  markViewed: protectedProcedure
    .input(z.string().min(1))
    .mutation(async ({ ctx: { auth }, input }) => {
      if (!(await getMapAccessRole(input, auth.user.id))) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      const removed = await db
        .delete(mapView)
        .where(and(eq(mapView.mapId, input), eq(mapView.userId, auth.user.id)))
        .returning({ mapId: mapView.mapId });
      return removed.length > 0;
    }),
  getChunks: protectedProcedure
    .input(
      z
        .object({
          mapId: z.string().min(1),
          minX: z
            .number()
            .int()
            .min(-MAX_CELL_COORDINATE)
            .max(MAX_CELL_COORDINATE),
          minY: z
            .number()
            .int()
            .min(-MAX_CELL_COORDINATE)
            .max(MAX_CELL_COORDINATE),
          maxX: z
            .number()
            .int()
            .min(-MAX_CELL_COORDINATE)
            .max(MAX_CELL_COORDINATE),
          maxY: z
            .number()
            .int()
            .min(-MAX_CELL_COORDINATE)
            .max(MAX_CELL_COORDINATE),
        })
        .refine(
          (range) =>
            range.maxX >= range.minX &&
            range.maxY >= range.minY &&
            range.maxX - range.minX < 128 &&
            range.maxY - range.minY < 128,
          'Chunk range must be ordered and smaller than 128 by 128.'
        )
    )
    .query(async ({ ctx: { auth }, input }) => {
      if (!(await getMapAccessRole(input.mapId, auth.user.id))) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      return db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .where(
          and(
            eq(mapChunk.mapId, input.mapId),
            gte(mapChunk.chunkX, input.minX),
            lte(mapChunk.chunkX, input.maxX),
            gte(mapChunk.chunkY, input.minY),
            lte(mapChunk.chunkY, input.maxY)
          )
        );
    }),
  getMapById: protectedProcedure
    .input(
      z.union([
        z.string().nullish(),
        z.object({
          id: z.string().min(1),
          includeChunks: z.boolean().default(true),
        }),
      ])
    )
    .query(async ({ input: request, ctx: { auth, i18n } }) => {
      const input =
        typeof request === 'object' && request ? request.id : request;
      const includeChunks =
        typeof request === 'object' && request ? request.includeChunks : true;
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

      const mapChunks = includeChunks
        ? await db
            .select(mapChunkColumnsWithoutMapId)
            .from(mapChunk)
            .where(eq(mapChunk.mapId, input))
        : [];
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
      const updated = await withMapBounds(input.mapId, async (tx, current) => {
        const [updated] = await tx
          .update(map)
          .set({
            backgroundAssetId: input.assetId ?? null,
            // First attachment fits the current map; replacing an image preserves alignment.
            ...(!current.backgroundAssetId && input.assetId
              ? {
                  backgroundX: current.minX,
                  backgroundY: current.minY,
                  backgroundWidth: current.width,
                  backgroundHeight: current.height,
                }
              : {}),
          })
          .where(eq(map.id, input.mapId))
          .returning({ id: map.id });
        if (!updated) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: ctx.i18n.t(msg`Map not found`),
          });
        }
        return updated;
      });
      publishCollectionChange(RefetchChannel.mapDetails(input.mapId));
      publishCollectionChange(RefetchChannel.mapList);
      return updated.id;
    }),
  setBounds: protectedProcedure
    .input(
      z
        .object({
          mapId: z.string().min(1),
          minX: z.number().int().min(-MAX_CELL_COORDINATE),
          minY: z.number().int().min(-MAX_CELL_COORDINATE),
          width: z.number().int().positive().max(MAX_CELL_COORDINATE * 2),
          height: z.number().int().positive().max(MAX_CELL_COORDINATE * 2),
        })
        .refine(
          (value) =>
            value.minX + value.width <= MAX_CELL_COORDINATE &&
            value.minY + value.height <= MAX_CELL_COORDINATE,
          'Bounds exceed the supported coordinate range'
        )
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
      // Manual override sets the active area exactly; it is not recomputed
      // from content and is not bound to the 1:1 growth rule.
      const [current] = await db
        .select({ id: map.id, backgroundAssetId: map.backgroundAssetId })
        .from(map)
        .where(eq(map.id, input.mapId))
        .limit(1);
      if (!current) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Map not found' });
      }
      await db
        .update(map)
        .set({
          minX: input.minX,
          minY: input.minY,
          width: input.width,
          height: input.height,
          ...(current.backgroundAssetId
            ? {
                backgroundX: input.minX,
                backgroundY: input.minY,
                backgroundWidth: input.width,
                backgroundHeight: input.height,
              }
            : {}),
        })
        .where(eq(map.id, input.mapId));
      publishCollectionChange(RefetchChannel.mapDetails(input.mapId));
      return input.mapId;
    }),
  insert: protectedProcedure
    .input(mapInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const { chunkSize, width, height } = {
        chunkSize: DEFAULT_CHUNK_SIZE,
        width: 16,
        height: 16,
      };
      const [created] = await db
        .insert(map)
        .values({
          name: input.name,
          public: input.public,
          ownerId: ctx.auth.user.id,
          width,
          height,
          chunkSize,
          initialWidth: width,
          initialHeight: height,
          backgroundWidth: width,
          backgroundHeight: height,
        })
        .returning({ id: map.id });
      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: ctx.i18n.t(msg`Failed to create map ${input.name}`),
        });
      }
      publishCollectionChange(RefetchChannel.mapList);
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
        .select({ id: map.id, ownerId: map.ownerId, public: map.public })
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

      await db.transaction(async (tx) => {
        const newMembers = await tx
          .insert(mapMember)
          .values(
            targetUserIds.map((userId) => ({
              mapId: input.mapId,
              role: input.role,
              userId,
            }))
          )
          .onConflictDoNothing()
          .returning({ userId: mapMember.userId });

        const newUserIds = new Set(newMembers.map((member) => member.userId));
        const existingUserIds = targetUserIds.filter(
          (userId) => !newUserIds.has(userId)
        );
        if (existingUserIds.length > 0) {
          await tx
            .update(mapMember)
            .set({ role: input.role })
            .where(
              and(
                eq(mapMember.mapId, input.mapId),
                inArray(mapMember.userId, existingUserIds)
              )
            );
        }
        if (!selectedMap.public && newMembers.length > 0) {
          await tx
            .insert(mapView)
            .values(
              newMembers.map(({ userId }) => ({ mapId: input.mapId, userId }))
            );
        }
      });

      // Notify all connected clients that the sharing list changed.
      publishCollectionChange(RefetchChannel.mapSharedWith);
      publishCollectionChange(RefetchChannel.mapList);
      publishCollectionChange(RefetchChannel.mapDetails(input.mapId));
      publishCollectionChange(RefetchChannel.mapTokens(input.mapId));
      publishCollectionChange(RefetchChannel.mapNotes(input.mapId));

      return { sharedCount: targetUserIds.length };
    }),
});
