import { TRPCError } from '@trpc/server';
import { and, eq, gte, lte, sql } from 'drizzle-orm';

import { db } from '@/db';
import { tokenVisibleThroughFog } from '@/db/fog-access';
import { assertPlayMapPosition, withMapBounds } from '@/db/map-bounds';
import { retrySerializationFailure } from '@/db/retry';
import {
  map,
  mapChunk,
  mapChunkColumnsWithoutMapId,
  mapFogGroup,
  note,
  tokenInstance,
  tokenInstanceCols,
  tokenTemplate,
  tokenTemplateWithAssetCols,
  asset,
} from '@/db/schema';
import { requireSessionAccess } from '@/db/session-access';
import {
  COLLECTION_RESET_CHANNEL,
  collectionChanges,
} from '@/server/collection-sync';
import { waitForCollectionSyncReady } from '@/server/collection-sync-listener';
import { joinPresence } from '@/server/presence';
import { RefetchChannel } from '@/utils/refetch-channels';
import {
  screenStateSchema,
  screenListenSchema,
  screenSessionSchema,
  screenMoveSchema,
  screenChunksSchema,
} from '@/utils/schemas/session-screen/validation';
import { getTokenGridSize } from '@/utils/token-instance';

import { protectedProcedure, router } from '../init';
import { getBackgroundUrl, getTileAssetUrls } from './map-read';
import { resolveTokenIcons } from './token';
import { resolveIconUrl } from './token-template';

export const sessionScreenRouter = router({
  getState: protectedProcedure
    .meta({
      openapi: {
        tags: ['Session Screen'],
        method: 'GET',
        path: '/session-screen/get-state',
      },
    })
    .input(screenSessionSchema)
    .query(async ({ ctx, input }) => {
      const snapshot = await db.transaction(
        async (tx) => {
          const access = await requireSessionAccess(
            tx,
            input.sessionId,
            ctx.auth.user.id,
            true
          );
          const mapId = access.session.currentMapId;
          if (!mapId) throw new TRPCError({ code: 'NOT_FOUND' });
          const [selected] = await tx
            .select()
            .from(map)
            .where(and(eq(map.id, mapId), eq(map.sessionId, input.sessionId)));
          if (!selected) throw new TRPCError({ code: 'NOT_FOUND' });
          const visible = and(
            eq(tokenInstance.mapId, mapId),
            eq(tokenInstance.visibility, 'public'),
            tokenVisibleThroughFog('player')
          );
          const tokens = await tx
            .select(tokenInstanceCols)
            .from(tokenInstance)
            .where(visible);
          const templates = await tx
            .selectDistinct(tokenTemplateWithAssetCols)
            .from(tokenInstance)
            .innerJoin(
              tokenTemplate,
              eq(tokenTemplate.id, tokenInstance.templateId)
            )
            .leftJoin(asset, eq(asset.id, tokenTemplate.iconAssetId))
            .where(visible);
          const fog = await tx
            .select()
            .from(mapFogGroup)
            .where(
              and(eq(mapFogGroup.mapId, mapId), eq(mapFogGroup.revealed, false))
            );
          const notes = await tx
            .select()
            .from(note)
            .where(and(eq(note.mapId, mapId), eq(note.visibility, 'players')));
          return {
            map: selected,
            tokens,
            templates,
            notes,
            fog,
            expiresInMs: access.expiresInMs,
            showTiles: access.session.showTiles,
          };
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' }
      );
      return screenStateSchema.parse({
        notes: snapshot.notes,
        expiresInMs: snapshot.expiresInMs,
        showTiles: snapshot.showTiles,
        map: {
          ...snapshot.map,
          accessRole: 'player' as const,
          fogGroups: snapshot.fog.map((g) => ({ ...g, name: 'Fog' })),
          chunks: [],
          backgroundUrl: await getBackgroundUrl(snapshot.map.backgroundAssetId),
        },
        tokens: await resolveTokenIcons(snapshot.tokens),
        templates: await Promise.all(snapshot.templates.map(resolveIconUrl)),
      });
    }),
  getChunks: protectedProcedure
    .meta({
      openapi: {
        tags: ['Session Screen'],
        method: 'GET',
        path: '/session-screen/get-chunks',
      },
    })
    .input(screenChunksSchema)
    .query(async ({ ctx, input }) => {
      const access = await requireSessionAccess(
        db,
        input.sessionId,
        ctx.auth.user.id,
        true
      );

      if (access.session.currentMapId !== input.mapId)
        throw new TRPCError({ code: 'CONFLICT' });

      const chunks = access.session.showTiles
        ? await db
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
            )
        : [];
      return { chunks, tileAssetUrls: await getTileAssetUrls(chunks) };
    }),
  moveToken: protectedProcedure
    .meta({
      openapi: {
        tags: ['Session Screen'],
        method: 'POST',
        path: '/session-screen/move-token',
      },
    })
    .input(screenMoveSchema)
    .mutation(async ({ ctx, input }) => {
      await retrySerializationFailure(() =>
        withMapBounds(input.expectedMapId, async (tx, current) => {
          const access = await requireSessionAccess(
            tx,
            input.sessionId,
            ctx.auth.user.id,
            true
          );

          if (access.session.currentMapId !== input.expectedMapId)
            throw new TRPCError({ code: 'CONFLICT' });

          const [target] = await tx
            .select({ id: map.id })
            .from(map)
            .where(
              and(
                eq(map.id, input.expectedMapId),
                eq(map.sessionId, input.sessionId),
                eq(map.kind, 'play')
              )
            );
          if (!target) throw new TRPCError({ code: 'FORBIDDEN' });
          const [updated] = await tx
            .update(tokenInstance)
            .set({
              posX: input.posX,
              posY: input.posY,
              modifiedBy: ctx.auth.user.id,
              version: sql`${tokenInstance.version} + 1`,
            })
            .where(
              and(
                eq(tokenInstance.id, input.id),
                eq(tokenInstance.mapId, input.expectedMapId),
                eq(tokenInstance.visibility, 'public'),
                eq(tokenInstance.version, input.expectedVersion),
                tokenVisibleThroughFog('player')
              )
            )
            .returning({
              id: tokenInstance.id,
              metadata: tokenInstance.metadata,
            });
          if (!updated)
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Token changed or is no longer visible. Retry the move.',
            });
          assertPlayMapPosition(
            current,
            input.posX,
            input.posY,
            getTokenGridSize(updated.metadata)
          );
        })
      );
    }),
  listen: protectedProcedure
    .input(screenListenSchema)
    .subscription(async function* ({ ctx, input, signal }) {
      const initialAccess = await requireSessionAccess(
        db,
        input.sessionId,
        ctx.auth.user.id,
        true
      );
      let currentMapId = initialAccess.session.currentMapId;
      const events = collectionChanges(signal);
      let leave = currentMapId
        ? joinPresence(currentMapId, ctx.auth.user.id, signal, input.clientId)
        : undefined;
      const refreshAccess = async () => {
        const access = await requireSessionAccess(
          db,
          input.sessionId,
          ctx.auth.user.id,
          true
        );
        if (currentMapId === access.session.currentMapId) return;
        leave?.();
        currentMapId = access.session.currentMapId;
        leave = currentMapId
          ? joinPresence(currentMapId, ctx.auth.user.id, signal, input.clientId)
          : undefined;
      };
      try {
        // Close the initial LISTEN race when possible; reconnection also sends a reset.
        await waitForCollectionSyncReady();
        await refreshAccess();
        yield { kind: 'refresh' as const, channel: null as string | null };
        for await (const { channel } of events) {
          if (
            channel === COLLECTION_RESET_CHANNEL ||
            channel === RefetchChannel.sessionDiscovery
          ) {
            await refreshAccess();
          }
          if (
            channel === COLLECTION_RESET_CHANNEL ||
            channel === RefetchChannel.sessionDiscovery ||
            channel === RefetchChannel.tokenTemplateList ||
            channel === RefetchChannel.tileLibrary ||
            (currentMapId &&
              [
                RefetchChannel.mapDetails(currentMapId),
                RefetchChannel.mapTokens(currentMapId),
                RefetchChannel.mapNotes(currentMapId),
                RefetchChannel.mapChunks(currentMapId),
                RefetchChannel.mapGmPresentation(currentMapId),
              ].includes(channel))
          )
            yield {
              kind: 'refresh' as const,
              channel: channel === COLLECTION_RESET_CHANNEL ? null : channel,
            };
        }
      } finally {
        await events.close();
        leave?.();
      }
    }),
});
