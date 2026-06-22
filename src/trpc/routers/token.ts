import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import { hasMapAccess, hasMapWriteAccess } from '@/db/access';
import { asset, map, tokenInstance, tokenTemplate } from '@/db/schema';
import {
  tokenInstanceDeleteSchema,
  tokenInstanceListSchema,
  tokenMoveSchema,
  tokenPlaceSchema,
} from '@/db/schemas/token-instance/validation';

import { protectedProcedure, router } from '../init';
import {
  placedTokenRowSelection,
  tokenAssetJoin,
  tokenTemplateJoin,
  toPlacedToken,
} from './token-shape';

async function assertCanReadMap(
  mapId: string,
  userId: string,
  message: string
) {
  const canRead = await hasMapAccess(mapId, userId);
  if (!canRead) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message,
    });
  }
}

async function getEditableMap(mapId: string, userId: string, message: string) {
  const canWrite = await hasMapWriteAccess(mapId, userId);
  if (!canWrite) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message,
    });
  }

  const [selectedMap] = await db
    .select({
      id: map.id,
      width: map.width,
      height: map.height,
    })
    .from(map)
    .where(eq(map.id, mapId))
    .limit(1);

  if (!selectedMap) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message,
    });
  }

  return selectedMap;
}

function assertInsideMap(
  input: { posX: number; posY: number },
  selectedMap: { width: number; height: number },
  message: string
) {
  if (input.posX >= selectedMap.width || input.posY >= selectedMap.height) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message,
    });
  }
}

async function getPlacedTokenById(id: string) {
  const [placedToken] = await db
    .select(placedTokenRowSelection)
    .from(tokenInstance)
    .innerJoin(tokenTemplate, tokenTemplateJoin)
    .leftJoin(asset, tokenAssetJoin)
    .where(eq(tokenInstance.id, id))
    .limit(1);

  if (!placedToken) {
    throw new TRPCError({
      code: 'NOT_FOUND',
      message: 'Token not found',
    });
  }

  return toPlacedToken(placedToken);
}

export const tokenRouter = router({
  listByMap: protectedProcedure
    .input(tokenInstanceListSchema)
    .query(async ({ ctx: { auth, i18n }, input }) => {
      await assertCanReadMap(
        input.mapId,
        auth.user.id,
        i18n.t(msg`You do not have access to this map`)
      );

      const rows = await db
        .select(placedTokenRowSelection)
        .from(tokenInstance)
        .innerJoin(tokenTemplate, tokenTemplateJoin)
        .leftJoin(asset, tokenAssetJoin)
        .where(eq(tokenInstance.mapId, input.mapId))
        .orderBy(asc(tokenInstance.createdAt), asc(tokenInstance.id));

      return rows.map(toPlacedToken);
    }),
  place: protectedProcedure
    .input(tokenPlaceSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const selectedMap = await getEditableMap(
        input.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners and GMs can place tokens`)
      );
      assertInsideMap(
        input,
        selectedMap,
        i18n.t(msg`Token position is outside the map bounds`)
      );

      const [template] = await db
        .select({ id: tokenTemplate.id })
        .from(tokenTemplate)
        .where(
          and(
            eq(tokenTemplate.id, input.templateId),
            or(
              eq(tokenTemplate.public, true),
              eq(tokenTemplate.createdBy, auth.user.id)
            )
          )
        )
        .limit(1);

      if (!template) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token template not found`),
        });
      }

      const [created] = await db
        .insert(tokenInstance)
        .values({
          id: input.id,
          mapId: input.mapId,
          templateId: input.templateId,
          posX: input.posX,
          posY: input.posY,
          ownerId: auth.user.id,
          modifiedBy: auth.user.id,
        })
        .returning({ id: tokenInstance.id });

      if (!created) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: i18n.t(msg`Failed to place token`),
        });
      }

      return getPlacedTokenById(created.id);
    }),
  move: protectedProcedure
    .input(tokenMoveSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [existingToken] = await db
        .select({
          id: tokenInstance.id,
          mapId: tokenInstance.mapId,
        })
        .from(tokenInstance)
        .where(eq(tokenInstance.id, input.id))
        .limit(1);

      if (!existingToken) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token not found`),
        });
      }

      const selectedMap = await getEditableMap(
        existingToken.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners and GMs can move tokens`)
      );
      assertInsideMap(
        input,
        selectedMap,
        i18n.t(msg`Token position is outside the map bounds`)
      );

      const [updated] = await db
        .update(tokenInstance)
        .set({
          posX: input.posX,
          posY: input.posY,
          modifiedBy: auth.user.id,
          version: sql`${tokenInstance.version} + 1`,
        })
        .where(eq(tokenInstance.id, input.id))
        .returning({ id: tokenInstance.id });

      if (!updated) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: i18n.t(msg`Failed to move token`),
        });
      }

      return getPlacedTokenById(updated.id);
    }),
  remove: protectedProcedure
    .input(tokenInstanceDeleteSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [existingToken] = await db
        .select({
          id: tokenInstance.id,
          mapId: tokenInstance.mapId,
        })
        .from(tokenInstance)
        .where(eq(tokenInstance.id, input.id))
        .limit(1);

      if (!existingToken) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token not found`),
        });
      }

      await getEditableMap(
        existingToken.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners and GMs can remove tokens`)
      );

      const [deleted] = await db
        .delete(tokenInstance)
        .where(eq(tokenInstance.id, input.id))
        .returning({
          id: tokenInstance.id,
          mapId: tokenInstance.mapId,
        });

      if (!deleted) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: i18n.t(msg`Failed to remove token`),
        });
      }

      return deleted;
    }),
});
