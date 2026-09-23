import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { map, tokenInstance, tokenTemplate } from '@/db/schema';
import {
  tokenInstanceDeleteSchema,
  tokenInstanceListSchema,
  tokenMoveSchema,
  tokenPatchSchema,
  tokenPlaceSchema,
} from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import { getTransactionId } from '@/db/transaction-id';
import { broadcastRefetch } from '@/server/refetch-bus';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

async function getEditableMap(
  mapId: string,
  userId: string,
  message: string,
  allowPlayer = false
) {
  const role = await getMapAccessRole(mapId, userId);
  const canWrite =
    role === 'owner' || role === 'gm' || (allowPlayer && role === 'player');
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

function tokenConflict(message: string) {
  return new TRPCError({
    code: 'CONFLICT',
    message,
  });
}

export const tokenRouter = router({
  list: protectedProcedure
    .input(tokenInstanceListSchema)
    .query(async ({ ctx: { auth }, input }) => {
      const userId = auth.user.id;
      const accessRole = await getMapAccessRole(input.mapId, userId);
      if (!accessRole) return [];

      const baseCondition = eq(tokenInstance.mapId, input.mapId);

      if (accessRole === 'owner') {
        return db.select().from(tokenInstance).where(baseCondition);
      }

      if (accessRole === 'gm') {
        return db
          .select()
          .from(tokenInstance)
          .where(
            and(
              baseCondition,
              or(
                eq(tokenInstance.visibility, 'public'),
                eq(tokenInstance.visibility, 'gm_only')
              )
            )
          );
      }

      return db
        .select()
        .from(tokenInstance)
        .where(and(baseCondition, eq(tokenInstance.visibility, 'public')));
    }),
  place: protectedProcedure
    .input(tokenPlaceSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const selectedMap = await getEditableMap(
        input.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners, GMs, and players can place tokens`),
        true
      );
      assertInsideMap(
        input,
        selectedMap,
        i18n.t(msg`Token position is outside the map bounds`)
      );

      const [template] = await db
        .select({
          id: tokenTemplate.id,
          metadata: tokenTemplate.metadata,
        })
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

      const result = await db.transaction(async (transaction) => {
        const [created] = await transaction
          .insert(tokenInstance)
          .values({
            id: input.id,
            mapId: input.mapId,
            templateId: input.templateId,
            posX: input.posX,
            posY: input.posY,
            metadata: normalizeTokenTemplateMetadata(template.metadata),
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

        return { txid: await getTransactionId(transaction) };
      });
      broadcastRefetch(RefetchChannel.mapTokens(input.mapId));
      return result;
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

      const result = await db.transaction(async (transaction) => {
        const [updated] = await transaction
          .update(tokenInstance)
          .set({
            posX: input.posX,
            posY: input.posY,
            modifiedBy: auth.user.id,
            version: sql`${tokenInstance.version} + 1`,
          })
          .where(
            and(
              eq(tokenInstance.id, input.id),
              eq(tokenInstance.version, input.expectedVersion)
            )
          )
          .returning({ id: tokenInstance.id });

        if (!updated) {
          throw tokenConflict(
            i18n.t(msg`This token changed elsewhere. Retry your edit.`)
          );
        }

        return { txid: await getTransactionId(transaction) };
      });
      broadcastRefetch(RefetchChannel.mapTokens(existingToken.mapId));
      return result;
    }),
  update: protectedProcedure
    .input(tokenPatchSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [existingToken] = await db
        .select({
          id: tokenInstance.id,
          mapId: tokenInstance.mapId,
          posX: tokenInstance.posX,
          posY: tokenInstance.posY,
          templateId: tokenInstance.templateId,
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
        i18n.t(msg`Only map owners and GMs can edit tokens`)
      );
      assertInsideMap(
        {
          posX: input.posX ?? existingToken.posX,
          posY: input.posY ?? existingToken.posY,
        },
        selectedMap,
        i18n.t(msg`Token position is outside the map bounds`)
      );

      if (input.templateId && input.templateId !== existingToken.templateId) {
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
      }

      const result = await db.transaction(async (transaction) => {
        const [updated] = await transaction
          .update(tokenInstance)
          .set({
            templateId: input.templateId,
            nameOverride: input.nameOverride,
            posX: input.posX,
            posY: input.posY,
            rotation: input.rotation,
            visibility: input.visibility,
            metadata: input.metadata,
            modifiedBy: auth.user.id,
            version: sql`${tokenInstance.version} + 1`,
          })
          .where(
            and(
              eq(tokenInstance.id, input.id),
              eq(tokenInstance.version, input.expectedVersion)
            )
          )
          .returning({ id: tokenInstance.id });

        if (!updated) {
          throw tokenConflict(
            i18n.t(msg`This token changed elsewhere. Retry your edit.`)
          );
        }

        return { txid: await getTransactionId(transaction) };
      });
      broadcastRefetch(RefetchChannel.mapTokens(existingToken.mapId));
      return result;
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

      const result = await db.transaction(async (transaction) => {
        const [deleted] = await transaction
          .delete(tokenInstance)
          .where(
            and(
              eq(tokenInstance.id, input.id),
              eq(tokenInstance.version, input.expectedVersion)
            )
          )
          .returning({ id: tokenInstance.id });

        if (!deleted) {
          throw tokenConflict(
            i18n.t(msg`This token changed elsewhere. Retry your edit.`)
          );
        }

        return { txid: await getTransactionId(transaction) };
      });
      broadcastRefetch(RefetchChannel.mapTokens(existingToken.mapId));
      return result;
    }),
});
