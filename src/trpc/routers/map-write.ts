import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, exists, inArray, or, sql } from 'drizzle-orm';
import { isDeepStrictEqual } from 'node:util';
import { ulid } from 'ulidx';
import { z } from 'zod';

import { db } from '@/db';
import { getMapAccessRole, hasMapWriteAccess } from '@/db/access';
import { assertPlayMapPosition, withMapBounds } from '@/db/map-bounds';
import { retrySerializationFailure } from '@/db/retry';
import {
  asset,
  map,
  mapChunk,
  mapMember,
  mapView,
  tileDefinition,
  tileShare,
} from '@/db/schema';
import { mapMemberDeleteSchema } from '@/db/schemas/map-member/validation';
import {
  mapInsertSchema,
  mapShareInputSchema,
  setMapBackgroundInputSchema,
  setMapBoundsInputSchema,
  setMapNameInputSchema,
} from '@/db/schemas/map/validation';
import {
  tileStrokeSchema,
  type TileStrokeChange,
} from '@/db/schemas/tile-definition/validation';
import { copyMapContent } from '@/db/session-duplicate';
import { MAP_BOUNDS_ERROR } from '@/utils/map-bounds';
import { DEFAULT_CHUNK_SIZE } from '@/utils/map-grid';

import { protectedProcedure, router } from '../init';

async function requireMapWriteAccess(
  mapId: string,
  userId: string,
  i18n: I18n
) {
  if (!(await hasMapWriteAccess(mapId, userId)))
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: i18n.t(msg`You do not have permission to modify this map`),
    });
}

export const mapWriteRouter = router({
  delete: protectedProcedure
    .meta({ openapi: { tags: ['Map'], method: 'POST', path: '/map/delete' } })
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx: { auth }, input }) => {
      await db.transaction(async (tx) => {
        const [owned] = await tx
          .select({ id: map.id })
          .from(map)
          .where(
            and(
              eq(map.id, input.id),
              eq(map.ownerId, auth.user.id),
              eq(map.kind, 'saved')
            )
          )
          .for('update');
        if (!owned) throw new TRPCError({ code: 'NOT_FOUND' });
        await tx
          .update(map)
          .set({ sourceMapId: null })
          .where(eq(map.sourceMapId, input.id));
        await tx.delete(map).where(eq(map.id, input.id));
      });
    }),
  paintTiles: protectedProcedure
    .meta({
      openapi: { tags: ['Map'], method: 'POST', path: '/map/paint-tiles' },
    })
    .input(tileStrokeSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const role = await getMapAccessRole(input.mapId, auth.user.id);
      if (!role) throw new TRPCError({ code: 'NOT_FOUND' });
      if (role !== 'owner' && role !== 'gm')
        throw new TRPCError({ code: 'FORBIDDEN' });

      const result = await retrySerializationFailure(() =>
        withMapBounds(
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
                  assertPlayMapPosition(currentMap, change.x, change.y);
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
        )
      );

      return result;
    }),
  setBackground: protectedProcedure
    .meta({
      openapi: { tags: ['Map'], method: 'POST', path: '/map/set-background' },
    })
    .input(setMapBackgroundInputSchema)
    .mutation(async ({ ctx, input }) => {
      await requireMapWriteAccess(input.mapId, ctx.auth.user.id, ctx.i18n);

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
      const updated = await retrySerializationFailure(() =>
        withMapBounds(input.mapId, async (tx, current) => {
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
        })
      );
      return updated.id;
    }),
  setBounds: protectedProcedure
    .meta({
      openapi: { tags: ['Map'], method: 'POST', path: '/map/set-bounds' },
    })
    .input(setMapBoundsInputSchema)
    .mutation(async ({ ctx, input }) => {
      await requireMapWriteAccess(input.mapId, ctx.auth.user.id, ctx.i18n);
      // Manual override sets the active area exactly; it is not recomputed
      // from content and is not bound to the 1:1 growth rule.
      await retrySerializationFailure(() =>
        withMapBounds(
          input.mapId,
          (tx, current) => {
            if (current.kind === 'play')
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: MAP_BOUNDS_ERROR,
              });
            return tx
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
          },
          () => false
        )
      );
      return input.mapId;
    }),
  rename: protectedProcedure
    .meta({ openapi: { tags: ['Map'], method: 'POST', path: '/map/rename' } })
    .input(setMapNameInputSchema)
    .mutation(async ({ ctx, input }) => {
      await requireMapWriteAccess(input.mapId, ctx.auth.user.id, ctx.i18n);
      const [renamed] = await db
        .update(map)
        .set({ name: input.name })
        .where(eq(map.id, input.mapId))
        .returning({ id: map.id, name: map.name });
      if (!renamed) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Map not found`),
        });
      }
      return renamed;
    }),
  insert: protectedProcedure
    .meta({ openapi: { tags: ['Map'], method: 'POST', path: '/map/insert' } })
    .input(mapInsertSchema)
    .mutation(async ({ input, ctx }) => {
      if (ctx.auth.user.isAnonymous) throw new TRPCError({ code: 'FORBIDDEN' });
      const { chunkSize, width, height } = {
        chunkSize: DEFAULT_CHUNK_SIZE,
        width: 64,
        height: 64,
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
      return created.id;
    }),
  share: protectedProcedure
    .meta({ openapi: { tags: ['Map'], method: 'POST', path: '/map/share' } })
    .input(mapShareInputSchema)
    .mutation(async ({ ctx, input }) => {
      await requireMapWriteAccess(input.mapId, ctx.auth.user.id, ctx.i18n);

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
      return { sharedCount: targetUserIds.length };
    }),
  revokeShare: protectedProcedure
    .meta({
      openapi: { tags: ['Map'], method: 'POST', path: '/map/revoke-share' },
    })
    .input(mapMemberDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      await requireMapWriteAccess(input.mapId, ctx.auth.user.id, ctx.i18n);

      const [selectedMap] = await db
        .select({ id: map.id, kind: map.kind })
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

      // The owner is never a mapMember row, so no extra guard is needed.
      const removed = await db
        .delete(mapMember)
        .where(
          and(
            eq(mapMember.mapId, input.mapId),
            eq(mapMember.userId, input.userId)
          )
        )
        .returning({ userId: mapMember.userId });

      if (removed.length) {
        await db
          .delete(mapView)
          .where(
            and(
              eq(mapView.mapId, input.mapId),
              eq(mapView.userId, input.userId)
            )
          );
      }
      return { revokedCount: removed.length };
    }),
  clone: protectedProcedure
    .meta({ openapi: { tags: ['Map'], method: 'POST', path: '/map/clone' } })
    .input(z.object({ mapId: z.string().min(1) }))
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      // Any user with access (owner/gm/player/viewer) can clone a saved map
      // into their own private copy.
      const role = await getMapAccessRole(input.mapId, auth.user.id);
      if (!role) throw new TRPCError({ code: 'NOT_FOUND' });
      return retrySerializationFailure(() =>
        db.transaction(async (tx) => {
          const [source] = await tx
            .select()
            .from(map)
            .where(eq(map.id, input.mapId))
            .for('update');
          if (!source) throw new TRPCError({ code: 'NOT_FOUND' });
          if (source.kind !== 'saved')
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: i18n.t(msg`Play maps cannot be cloned`),
            });
          const cloneId = ulid();
          await tx.insert(map).values({
            ...source,
            id: cloneId,
            kind: 'saved',
            sessionId: null,
            sourceMapId: null,
            sessionOrder: null,
            ownerId: auth.user.id,
            name: `${source.name} (copy)`,
            public: false,
            createdAt: undefined,
            updatedAt: undefined,
          });
          await copyMapContent(tx, input.mapId, cloneId);
          return cloneId;
        })
      );
    }),
});
