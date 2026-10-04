import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gte,
  lte,
  ilike,
  inArray,
  isNotNull,
  ne,
  or,
  sql,
} from 'drizzle-orm';
import { isDeepStrictEqual } from 'node:util';

import { db } from '@/db';
import { getMapAccessRole, hasMapWriteAccess } from '@/db/access';
import { withMapBounds } from '@/db/map-bounds';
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
  tileDefinition,
  tileShare,
  user,
} from '@/db/schema';
import {
  getMapByIdInputSchema,
  mapChunksInputSchema,
  mapIdInputSchema,
  mapInsertSchema,
  mapShareInputSchema,
  setMapBackgroundInputSchema,
  setMapBoundsInputSchema,
} from '@/db/schemas/map/validation';
import {
  tileStrokeSchema,
  type TileStrokeChange,
} from '@/db/schemas/tile-definition/validation';
import { withMapSessionActivity } from '@/db/session-cleanup';
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { DEFAULT_CHUNK_SIZE } from '@/utils/map-grid';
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

async function getTileAssetUrls(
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

export const mapRouter = router({
  list: protectedProcedure
    .input(mapListInputSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const cursor = input.cursor ?? 0;
      const trimmedSearch = input.search.trim();
      const searchPattern = `%${trimmedSearch}%`;
      // A map is visible if public, owned, or shared (a map_member row). The
      // member join is 1:1 ((map_id, user_id) PK), so it never inflates the count.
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
      const visibilityFilter =
        input.visibility === 'all'
          ? undefined
          : input.visibility === 'public'
            ? eq(map.public, true)
            : input.visibility === 'owned'
              ? eq(map.ownerId, auth.user.id)
              : and(
                  ne(map.ownerId, auth.user.id),
                  eq(map.public, false),
                  isNotNull(mapMember.userId)
                );
      const where = and(
        eq(map.kind, 'saved'),
        input.manageableOnly
          ? or(eq(map.ownerId, auth.user.id), eq(mapMember.role, 'gm'))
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
  paintTiles: protectedProcedure
    .input(tileStrokeSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const role = await getMapAccessRole(input.mapId, auth.user.id);
      if (!role) throw new TRPCError({ code: 'NOT_FOUND' });
      if (role !== 'owner' && role !== 'gm')
        throw new TRPCError({ code: 'FORBIDDEN' });

      const result = await withMapBounds(
        input.mapId,
        async (tx, currentMap) => {
          const imageAssetIds = [
            ...new Set(
              input.changes.flatMap(({ next }) => {
                if (!next || typeof next !== 'object' || Array.isArray(next))
                  return [];
                const value = next as Record<string, unknown>;
                return value.kind === 'texture' &&
                  typeof value.assetId === 'string'
                  ? [value.assetId]
                  : [];
              })
            ),
          ].sort();
          if (imageAssetIds.length) {
            const imageAssets = await tx
              .select({ id: asset.id })
              .from(asset)
              .where(
                and(
                  inArray(asset.id, imageAssetIds),
                  or(
                    eq(asset.createdBy, auth.user.id),
                    exists(
                      tx
                        .select({ id: tileDefinition.id })
                        .from(tileDefinition)
                        .innerJoin(
                          tileShare,
                          eq(tileShare.tileId, tileDefinition.id)
                        )
                        .where(
                          and(
                            eq(tileDefinition.assetId, asset.id),
                            eq(tileShare.userId, auth.user.id)
                          )
                        )
                    ),
                    // Placed textures belong to the map's content and remain
                    // usable by its editors after library access is revoked.
                    sql`EXISTS (
                    SELECT 1 FROM ${mapChunk}, jsonb_each(${mapChunk.tiles}) AS cell
                    WHERE ${mapChunk.mapId} = ${input.mapId}
                      AND cell.value->>'kind' = 'texture'
                      AND cell.value->>'assetId' = ${asset.id}
                  )`
                  )
                )
              )
              .orderBy(asset.id)
              .for('share');
            if (imageAssets.length !== imageAssetIds.length)
              throw new TRPCError({ code: 'NOT_FOUND' });
          }
          const grouped = new Map<string, typeof input.changes>();
          for (const change of input.changes) {
            const chunkX = Math.floor(change.x / currentMap.chunkSize);
            const chunkY = Math.floor(change.y / currentMap.chunkSize);
            const groupKey = `${chunkX}:${chunkY}`;
            const group = grouped.get(groupKey) ?? [];
            group.push(change);
            grouped.set(groupKey, group);
          }

          const changed: {
            x: number;
            y: number;
            before: TileStrokeChange['expected'];
            after: TileStrokeChange['next'];
          }[] = [];
          let expandsBounds = false;

          for (const [groupKey, group] of grouped) {
            const [chunkX, chunkY] = groupKey.split(':').map(Number);
            const [chunk] = await tx
              .select()
              .from(mapChunk)
              .where(
                and(
                  eq(mapChunk.mapId, input.mapId),
                  eq(mapChunk.chunkX, chunkX!),
                  eq(mapChunk.chunkY, chunkY!),
                  eq(mapChunk.layer, 'terrain')
                )
              )
              .for('update');
            const tiles = { ...chunk?.tiles };
            let chunkChanged = false;

            for (const change of group) {
              const localX = change.x - chunkX! * currentMap.chunkSize;
              const localY = change.y - chunkY! * currentMap.chunkSize;
              const key = `${localX},${localY}`;
              const before = (
                Object.hasOwn(tiles, key) ? tiles[key] : null
              ) as TileStrokeChange['expected'];
              if (!isDeepStrictEqual(before, change.expected))
                throw new TRPCError({
                  code: 'CONFLICT',
                  message: i18n.t(
                    msg`A tile changed while this stroke was being edited.`
                  ),
                });
              if (isDeepStrictEqual(before, change.next)) continue;

              if (change.next) {
                tiles[key] = change.next;
                if (
                  change.x < currentMap.minX ||
                  change.x >= currentMap.minX + currentMap.width ||
                  change.y < currentMap.minY ||
                  change.y >= currentMap.minY + currentMap.height
                )
                  expandsBounds = true;
              } else {
                delete tiles[key];
              }
              chunkChanged = true;
              changed.push({
                x: change.x,
                y: change.y,
                before,
                after: change.next,
              });
            }

            if (!chunkChanged) continue;
            if (chunk) {
              await tx
                .update(mapChunk)
                .set({
                  tiles,
                  version: sql`${mapChunk.version} + 1`,
                })
                .where(
                  and(
                    eq(mapChunk.mapId, input.mapId),
                    eq(mapChunk.chunkX, chunkX!),
                    eq(mapChunk.chunkY, chunkY!),
                    eq(mapChunk.layer, 'terrain')
                  )
                );
            } else {
              await tx.insert(mapChunk).values({
                mapId: input.mapId,
                chunkX: chunkX!,
                chunkY: chunkY!,
                layer: 'terrain',
                tiles,
                version: 1,
              });
            }
          }
          return { changed, expandsBounds };
        },
        ({ expandsBounds }) => expandsBounds
      );

      if (result.changed.length) {
        publishCollectionChange(RefetchChannel.mapChunks(input.mapId));
        if (result.expandsBounds) {
          publishCollectionChange(RefetchChannel.mapDetails(input.mapId));
          publishCollectionChange(RefetchChannel.mapList);
        }
      }
      return result;
    }),
  getMapById: protectedProcedure
    .input(getMapByIdInputSchema)
    .query(async ({ input: request, ctx: { auth, i18n } }) => {
      const input =
        typeof request === 'object' && request ? request.id : request;
      const includeChunks =
        typeof request === 'object' && request ? request.includeChunks : true;
      if (!input) {
        return;
      }
      const [selectedMap] = await db
        .select({ mapData: mapColumns })
        .from(map)
        .where(eq(map.id, input))
        .limit(1);

      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Map with id ${input} not found`),
        });
      }

      const accessRole = await getMapAccessRole(input, auth.user.id);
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
            .innerJoin(map, eq(map.id, mapChunk.mapId))
            .leftJoin(gameSession, eq(gameSession.id, map.sessionId))
            .where(
              and(
                eq(mapChunk.mapId, input),
                or(eq(map.kind, 'saved'), eq(gameSession.showTiles, true))
              )
            )
        : [];
      const backgroundUrl = await getBackgroundUrl(
        selectedMap.mapData.backgroundAssetId
      );
      return {
        ...selectedMap.mapData,
        accessRole,
        backgroundUrl,
        chunks: mapChunks,
        tileAssetUrls: await getTileAssetUrls(mapChunks),
      };
    }),
  sharedWith: protectedProcedure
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
          .select({ id: user.id, name: user.name, role: sessionMember.role })
          .from(sessionMember)
          .innerJoin(user, eq(sessionMember.userId, user.id))
          .where(eq(sessionMember.sessionId, selectedMap.sessionId!))
          .orderBy(asc(user.name));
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
    .input(setMapBackgroundInputSchema)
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
    .input(setMapBoundsInputSchema)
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
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Map not found`),
        });
      }
      await withMapSessionActivity(input.mapId, (tx) =>
        tx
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
          .where(eq(map.id, input.mapId))
      );
      publishCollectionChange(RefetchChannel.mapDetails(input.mapId));
      return input.mapId;
    }),
  insert: protectedProcedure
    .input(mapInsertSchema)
    .mutation(async ({ input, ctx }) => {
      const { chunkSize, width, height } = {
        chunkSize: DEFAULT_CHUNK_SIZE,
        width: 32,
        height: 32,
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
    .input(mapShareInputSchema)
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
        .select({
          id: map.id,
          ownerId: map.ownerId,
          public: map.public,
          kind: map.kind,
        })
        .from(map)
        .where(eq(map.id, input.mapId))
        .limit(1);
      if (!selectedMap) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Map not found`),
        });
      }

      if (selectedMap.kind === 'play') {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: ctx.i18n.t(
            msg`Play maps use session membership and cannot be shared individually`
          ),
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
