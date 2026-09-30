import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, or, sql } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { withMapBounds } from '@/db/map-bounds';
import {
  map,
  tokenInstance,
  tokenInstanceCols,
  tokenTemplate,
} from '@/db/schema';
import {
  tokenInstanceDeleteSchema,
  tokenInstanceListSchema,
  tokenInstanceSchema,
  tokenMoveSchema,
  tokenPatchSchema,
  tokenPlaceSchema,
} from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import { withMapSessionActivity } from '@/db/session-cleanup';
import { publishCollectionChange } from '@/server/collection-sync';
import { RefetchChannel } from '@/utils/refetch-channels';
import {
  canActOnToken,
  getReadableTokenVisibilities,
} from '@/utils/token-instance';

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
      kind: map.kind,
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

  return { ...selectedMap, role };
}

function tokenConflict(message: string) {
  return new TRPCError({
    code: 'CONFLICT',
    message,
  });
}

export const tokenRouter = router({
  listForMap: protectedProcedure
    .input(tokenInstanceListSchema)
    .output(tokenInstanceSchema.array())
    .query(async ({ ctx: { auth }, input }) => {
      const userId = auth.user.id;
      const accessRole = await getMapAccessRole(input.mapId, userId);
      if (!accessRole) return [];

      return db
        .select(tokenInstanceCols)
        .from(tokenInstance)
        .innerJoin(map, eq(map.id, tokenInstance.mapId))
        .where(
          and(
            eq(tokenInstance.mapId, input.mapId),
            accessRole === 'player'
              ? or(eq(map.kind, 'saved'), eq(tokenInstance.ownerId, userId))
              : undefined,
            inArray(
              tokenInstance.visibility,
              getReadableTokenVisibilities(accessRole)
            )
          )
        );
    }),
  getForMap: protectedProcedure
    .input(
      tokenInstanceListSchema.extend({ id: tokenInstanceDeleteSchema.shape.id })
    )
    .output(tokenInstanceSchema.nullable())
    .query(async ({ ctx: { auth }, input }) => {
      const accessRole = await getMapAccessRole(input.mapId, auth.user.id);
      if (!accessRole) return null;

      const [token] = await db
        .select(tokenInstanceCols)
        .from(tokenInstance)
        .innerJoin(map, eq(map.id, tokenInstance.mapId))
        .where(
          and(
            eq(tokenInstance.mapId, input.mapId),
            eq(tokenInstance.id, input.id),
            accessRole === 'player'
              ? or(
                  eq(map.kind, 'saved'),
                  eq(tokenInstance.ownerId, auth.user.id)
                )
              : undefined,
            inArray(
              tokenInstance.visibility,
              getReadableTokenVisibilities(accessRole)
            )
          )
        )
        .limit(1);
      return token ?? null;
    }),
  create: protectedProcedure
    .input(tokenPlaceSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      await getEditableMap(
        input.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners, GMs, and players can place tokens`),
        true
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

      const created = await withMapBounds(input.mapId, async (tx) => {
        const [created] = await tx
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
          .returning();

        if (!created) {
          throw new TRPCError({
            code: 'INTERNAL_SERVER_ERROR',
            message: i18n.t(msg`Failed to place token`),
          });
        }
        return created;
      });
      publishCollectionChange(RefetchChannel.mapDetails(input.mapId));
      publishCollectionChange(RefetchChannel.mapList);
      publishCollectionChange(
        RefetchChannel.mapTokens(input.mapId),
        created.id
      );
      return created;
    }),
  move: protectedProcedure
    .input(tokenMoveSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [existingToken] = await db
        .select({
          id: tokenInstance.id,
          mapId: tokenInstance.mapId,
          visibility: tokenInstance.visibility,
          ownerId: tokenInstance.ownerId,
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
        i18n.t(msg`Only map owners, GMs, and players can move tokens`),
        true
      );
      if (
        !canActOnToken(
          selectedMap.kind,
          selectedMap.role,
          existingToken,
          auth.user.id
        )
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You cannot move this token`),
        });
      }

      await withMapBounds(existingToken.mapId, async (tx) => {
        const [updated] = await tx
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
        return updated;
      });
      publishCollectionChange(RefetchChannel.mapDetails(existingToken.mapId));
      publishCollectionChange(RefetchChannel.mapList);
      publishCollectionChange(
        RefetchChannel.mapTokens(existingToken.mapId),
        input.id
      );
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
          metadata: tokenInstance.metadata,
          templateId: tokenInstance.templateId,
          visibility: tokenInstance.visibility,
          ownerId: tokenInstance.ownerId,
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
        i18n.t(msg`Only map owners, GMs, and players can edit tokens`),
        true
      );
      if (
        !canActOnToken(
          selectedMap.kind,
          selectedMap.role,
          existingToken,
          auth.user.id
        )
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You cannot edit this token`),
        });
      }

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

      const positionChanged =
        (input.posX !== undefined && input.posX !== existingToken.posX) ||
        (input.posY !== undefined && input.posY !== existingToken.posY) ||
        (input.metadata !== undefined &&
          input.metadata.gridSize !== existingToken.metadata.gridSize);
      const writeToken = async (tx: Pick<typeof db, 'update'>) => {
        const [updated] = await tx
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
          .returning();

        if (!updated) {
          throw tokenConflict(
            i18n.t(msg`This token changed elsewhere. Retry your edit.`)
          );
        }
        return updated;
      };
      // Non-spatial edits skip bounds calculation but still refresh session activity.
      const updated = positionChanged
        ? await withMapBounds(existingToken.mapId, writeToken)
        : await withMapSessionActivity(existingToken.mapId, writeToken);
      if (positionChanged) {
        publishCollectionChange(RefetchChannel.mapDetails(existingToken.mapId));
        publishCollectionChange(RefetchChannel.mapList);
      }
      publishCollectionChange(
        RefetchChannel.mapTokens(existingToken.mapId),
        updated.id
      );
      return updated;
    }),
  delete: protectedProcedure
    .input(tokenInstanceDeleteSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const [existingToken] = await db
        .select({
          id: tokenInstance.id,
          mapId: tokenInstance.mapId,
          visibility: tokenInstance.visibility,
          ownerId: tokenInstance.ownerId,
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
        i18n.t(msg`You cannot remove this token`),
        true
      );
      if (
        !canActOnToken(
          selectedMap.kind,
          selectedMap.role,
          existingToken,
          auth.user.id,
          'delete'
        )
      )
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(msg`You cannot remove this token`),
        });

      const deleted = await withMapBounds(existingToken.mapId, async (tx) => {
        const [deleted] = await tx
          .delete(tokenInstance)
          .where(
            and(
              eq(tokenInstance.id, input.id),
              eq(tokenInstance.version, input.expectedVersion)
            )
          )
          .returning();

        if (!deleted) {
          throw tokenConflict(
            i18n.t(msg`This token changed elsewhere. Retry your edit.`)
          );
        }
        return deleted;
      });
      publishCollectionChange(RefetchChannel.mapDetails(existingToken.mapId));
      publishCollectionChange(RefetchChannel.mapList);
      publishCollectionChange(
        RefetchChannel.mapTokens(existingToken.mapId),
        deleted.id
      );
      return deleted;
    }),
});
