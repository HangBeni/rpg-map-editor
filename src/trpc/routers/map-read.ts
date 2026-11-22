import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import {
  asset,
  gameSession,
  map,
  mapChunk,
  mapChunkColumnsWithoutMapId,
  mapColumns,
  mapMember,
  mapView,
  sessionMember,
  user,
} from '@/db/schema';
import { mapFogGroup } from '@/db/schemas/map-fog-group';
import type { MapFogGroup } from '@/db/schemas/map-fog-group/validation';
import {
  getMapByIdInputSchema,
  mapChunksInputSchema,
  mapIdInputSchema,
} from '@/db/schemas/map/validation';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import {
  type MapTableSortColumn,
  mapListInputSchema,
} from '@/utils/schemas/browsing';

import { protectedProcedure, router } from '../init';

export async function getBackgroundUrl(
  backgroundAssetId: string | null | undefined
): Promise<string | undefined> {
  if (!backgroundAssetId) return undefined;
  try {
    const [backgroundAsset] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, backgroundAssetId))
      .limit(1);
    const key = backgroundAsset ? getS3Key(backgroundAsset.url) : null;
    return key ? await getPresignedUrl(key) : undefined;
  } catch {
    return undefined;
  }
}

export async function getTileAssetUrls(
  chunks: { tiles: Record<string, unknown> }[]
): Promise<Record<string, string>> {
  const assetIds = new Set<string>();
  for (const chunk of chunks) {
    for (const value of Object.values(chunk.tiles)) {
      if (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        (value as Record<string, unknown>).kind === 'texture' &&
        typeof (value as Record<string, unknown>).assetId === 'string'
      )
        assetIds.add((value as Record<string, unknown>).assetId as string);
    }
  }
  if (assetIds.size === 0) return {};
  const assets = await db
    .select()
    .from(asset)
    .where(inArray(asset.id, [...assetIds]));
  const urls: Record<string, string> = {};
  await Promise.all(
    assets.map(async (row) => {
      const key = getS3Key(row.url);
      if (key) urls[row.id] = await getPresignedUrl(key);
    })
  );
  return urls;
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

export function mapBrowseQuery(
  userId: string,
  input: typeof mapListInputSchema._output
) {
  const trimmedSearch = input.search.trim();
  const searchPattern = `%${trimmedSearch}%`;
  // A map is visible if public, owned, or shared (a map_member row). The
  // member join is 1:1 ((map_id, user_id) PK), so it never inflates the count.
  const memberJoin = and(
    eq(mapMember.mapId, map.id),
    eq(mapMember.userId, userId)
  );
  const accessibleMaps = or(
    eq(map.public, true),
    eq(map.ownerId, userId),
    isNotNull(mapMember.userId)
  );
  const visibilityFilter =
    input.visibility === 'all'
      ? undefined
      : input.visibility === 'public'
        ? eq(map.public, true)
        : input.visibility === 'owned'
          ? eq(map.ownerId, userId)
          : and(
              ne(map.ownerId, userId),
              eq(map.public, false),
              isNotNull(mapMember.userId)
            );
  const where = and(
    eq(map.kind, 'saved'),
    input.manageableOnly
      ? or(eq(map.ownerId, userId), eq(mapMember.role, 'gm'))
      : undefined,
    accessibleMaps,
    visibilityFilter,
    trimmedSearch
      ? or(ilike(map.name, searchPattern), ilike(map.id, searchPattern))
      : undefined
  );
  const orderBy = input.sorting.map((sortingRule) => {
    const column = sortableMapColumns[sortingRule.id];
    return sortingRule.desc ? desc(column) : asc(column);
  });

  orderBy.push(desc(map.updatedAt), asc(map.id));

  return { memberJoin, where, orderBy };
}

export const mapReadRouter = router({
  list: protectedProcedure
    .meta({ openapi: { tags: ['Map'], method: 'GET', path: '/map/list' } })
    .input(mapListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const { memberJoin, where, orderBy } = mapBrowseQuery(
        auth.user.id,
        input
      );
      const viewJoin = and(
        eq(mapView.mapId, map.id),
        eq(mapView.userId, auth.user.id)
      );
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
    .meta({
      openapi: { tags: ['Map'], method: 'POST', path: '/map/mark-viewed' },
    })
    .input(mapIdInputSchema)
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
    .meta({
      openapi: { tags: ['Map'], method: 'GET', path: '/map/get-chunks' },
    })
    .input(mapChunksInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      if (!(await getMapAccessRole(input.mapId, auth.user.id))) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }
      const chunks = await db
        .select(mapChunkColumnsWithoutMapId)
        .from(mapChunk)
        .innerJoin(map, eq(map.id, mapChunk.mapId))
        .leftJoin(gameSession, eq(gameSession.id, map.sessionId))
        .where(
          and(
            or(eq(map.kind, 'saved'), eq(gameSession.showTiles, true)),
            eq(mapChunk.mapId, input.mapId),
            gte(mapChunk.chunkX, input.minX),
            lte(mapChunk.chunkX, input.maxX),
            gte(mapChunk.chunkY, input.minY),
            lte(mapChunk.chunkY, input.maxY)
          )
        );
      return {
        chunks,
        tileAssetUrls: await getTileAssetUrls(chunks),
      };
    }),
  getMapById: protectedProcedure
    .meta({
      openapi: { tags: ['Map'], method: 'GET', path: '/map/get-map-by-id' },
    })
    .input(getMapByIdInputSchema)
    .query(async ({ input, ctx: { auth, i18n } }) => {
      if (!input.id) {
        return;
      }
      const [selectedMap] = await db
        .select({ mapData: mapColumns })
        .from(map)
        .where(eq(map.id, input.id))
        .limit(1);

      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input.id} not found`),
        });
      }

      const accessRole = await getMapAccessRole(input.id, auth.user.id);
      if (!accessRole) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You do not have access to this map`),
        });
      }

      const mapChunks = input.includeChunks
        ? await db
            .select(mapChunkColumnsWithoutMapId)
            .from(mapChunk)
            .innerJoin(map, eq(map.id, mapChunk.mapId))
            .leftJoin(gameSession, eq(gameSession.id, map.sessionId))
            .where(
              and(
                eq(mapChunk.mapId, input.id),
                or(eq(map.kind, 'saved'), eq(gameSession.showTiles, true)),
                ...(input.minX !== undefined && input.maxX !== undefined
                  ? [
                      gte(mapChunk.chunkX, input.minX),
                      lte(mapChunk.chunkX, input.maxX),
                    ]
                  : []),
                ...(input.minY !== undefined && input.maxY !== undefined
                  ? [
                      gte(mapChunk.chunkY, input.minY),
                      lte(mapChunk.chunkY, input.maxY),
                    ]
                  : [])
              )
            )
        : [];
      const [backgroundUrl, fogGroups] = await Promise.all([
        getBackgroundUrl(selectedMap.mapData.backgroundAssetId),
        input.forPreview
          ? Promise.resolve<MapFogGroup[]>([])
          : db
              .select()
              .from(mapFogGroup)
              .where(eq(mapFogGroup.mapId, input.id))
              .orderBy(mapFogGroup.id),
      ]);
      return {
        ...selectedMap.mapData,
        accessRole,
        fogGroups:
          accessRole === 'owner' || accessRole === 'gm'
            ? fogGroups
            : fogGroups
                .filter((group) => !group.revealed)
                .map((group) => ({ ...group, name: 'Fog' })),
        backgroundUrl,
        chunks: mapChunks,
        tileAssetUrls: await getTileAssetUrls(mapChunks),
      };
    }),
  sharedWith: protectedProcedure
    .meta({
      openapi: { tags: ['Map'], method: 'GET', path: '/map/shared-with' },
    })
    .input(mapIdInputSchema)
    .query(async ({ ctx: { auth, i18n }, input }) => {
      const accessRole = await getMapAccessRole(input, auth.user.id);
      if (!accessRole) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You do not have access to this map`),
        });
      }

      const [selectedMap] = await db
        .select({
          ownerId: map.ownerId,
          kind: map.kind,
          sessionId: map.sessionId,
        })
        .from(map)
        .where(eq(map.id, input))
        .limit(1);
      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }

      if (selectedMap.kind === 'play') {
        return db
          .select({
            id: user.id,
            name: user.name,
            username: user.username,
            displayUsername: user.displayUsername,
            showName: user.showName,
            role: sessionMember.role,
          })
          .from(sessionMember)
          .innerJoin(user, eq(sessionMember.userId, user.id))
          .where(eq(sessionMember.sessionId, selectedMap.sessionId!))
          .orderBy(asc(user.name));
      }

      const [owner] = await db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
        })
        .from(user)
        .where(eq(user.id, selectedMap.ownerId))
        .limit(1);

      const members = await db
        .select({
          id: user.id,
          name: user.name,
          username: user.username,
          displayUsername: user.displayUsername,
          showName: user.showName,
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
          ? [
              {
                id: owner.id,
                name: owner.name,
                username: owner.username,
                showName: owner.showName,
                role: 'owner' as const,
              },
            ]
          : []),
        ...members,
      ];
    }),
});
