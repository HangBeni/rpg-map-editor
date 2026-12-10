import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray, sql } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole, getTokenTemplateAccessRole } from '@/db/access';
import { tokenVisibleThroughFog } from '@/db/fog-access';
import { assertPlayMapPosition, withMapBounds } from '@/db/map-bounds';
import { retrySerializationFailure } from '@/db/retry';
import {
  asset,
  map,
  tokenInstance,
  tokenInstanceCols,
  tokenTemplate,
} from '@/db/schema';
import {
  tokenInstanceDeleteSchema,
  tokenInstanceListSchema,
  tokenInstanceMapListSchema,
  tokenInstanceSchema,
  tokenMoveManySchema,
  tokenPatchSchema,
  tokenPlaceSchema,
  type TokenInstance,
} from '@/db/schemas/token-instance/validation';
import { normalizeTokenTemplateMetadata } from '@/db/schemas/token-template/metadata/validation';
import { requireSessionAccess } from '@/db/session-access';
import { withMapSessionActivity } from '@/db/session-activity';
import {
  assertInventoryPortraits,
  getInventoryPortraitIds,
} from '@/server/inventory-portraits';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { MAX_KEYED_REFRESH_IDS } from '@/utils/refetch-channels';
import {
  canActOnToken,
  getTokenGridSize,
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
      sessionId: map.sessionId,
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

export async function resolveTokenIcons(tokens: TokenInstance[]) {
  const assetIds = [
    ...new Set(
      tokens
        .map((token) => token.metadata.iconAssetId)
        .filter((id): id is string => typeof id === 'string' && !!id)
    ),
  ];
  if (!assetIds.length)
    return tokens.map((token) => ({ ...token, iconAsset: null }));
  const assets = await db
    .select()
    .from(asset)
    .where(and(inArray(asset.id, assetIds), eq(asset.type, 'image')));
  const icons = new Map(
    await Promise.all(
      assets.map(async (icon) => {
        const key = getS3Key(icon.url);
        return [
          icon.id,
          { ...icon, url: key ? await getPresignedUrl(key) : icon.url },
        ] as const;
      })
    )
  );
  return tokens.map((token) => ({
    ...token,
    iconAsset:
      typeof token.metadata.iconAssetId === 'string'
        ? (icons.get(token.metadata.iconAssetId) ?? null)
        : null,
  }));
}

export async function getReadableMapToken(
  mapId: string,
  id: string,
  userId: string
) {
  const accessRole = await getMapAccessRole(mapId, userId);
  if (!accessRole) return null;
  const [token] = await db
    .select(tokenInstanceCols)
    .from(tokenInstance)
    .innerJoin(map, eq(map.id, tokenInstance.mapId))
    .where(
      and(
        eq(tokenInstance.mapId, mapId),
        eq(tokenInstance.id, id),
        inArray(
          tokenInstance.visibility,
          getReadableTokenVisibilities(accessRole)
        ),
        tokenVisibleThroughFog(accessRole)
      )
    )
    .limit(1);
  return token ?? null;
}

export const tokenRouter = router({
  listForMap: protectedProcedure
    .meta({
      openapi: { tags: ['Token'], method: 'GET', path: '/token/list-for-map' },
    })
    .input(
      tokenInstanceMapListSchema.extend({
        ids: tokenInstanceSchema.shape.id
          .array()
          .min(1)
          .max(MAX_KEYED_REFRESH_IDS)
          .optional(),
      })
    )
    .output(tokenInstanceSchema.array())
    .query(async ({ ctx: { auth }, input }) => {
      const userId = auth.user.id;
      const accessRole = await getMapAccessRole(input.mapId, userId);
      if (!accessRole) return [];

      const tokens = await db
        .select(tokenInstanceCols)
        .from(tokenInstance)
        .innerJoin(map, eq(map.id, tokenInstance.mapId))
        .where(
          and(
            eq(tokenInstance.mapId, input.mapId),
            input.ids ? inArray(tokenInstance.id, input.ids) : undefined,
            inArray(
              tokenInstance.visibility,
              getReadableTokenVisibilities(accessRole)
            ),
            input.forPreview ? undefined : tokenVisibleThroughFog(accessRole)
          )
        );
      return resolveTokenIcons(tokens);
    }),
  getForMap: protectedProcedure
    .meta({
      openapi: { tags: ['Token'], method: 'GET', path: '/token/get-for-map' },
    })
    .input(
      tokenInstanceListSchema.extend({ id: tokenInstanceDeleteSchema.shape.id })
    )
    .output(tokenInstanceSchema.nullable())
    .query(async ({ ctx: { auth }, input }) => {
      const token = await getReadableMapToken(
        input.mapId,
        input.id,
        auth.user.id
      );
      if (!token) return null;
      const [resolved] = await resolveTokenIcons([token]);
      return resolved ?? null;
    }),
  create: protectedProcedure
    .meta({
      openapi: { tags: ['Token'], method: 'POST', path: '/token/create' },
    })
    .input(tokenPlaceSchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      if (auth.user.isAnonymous) throw new TRPCError({ code: 'FORBIDDEN' });
      await getEditableMap(
        input.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners, GMs, and players can place tokens`),
        true
      );

      if (!(await getTokenTemplateAccessRole(input.templateId, auth.user.id))) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token template not found`),
        });
      }
      const [template] = await db
        .select({
          id: tokenTemplate.id,
          metadata: tokenTemplate.metadata,
          description: tokenTemplate.description,
        })
        .from(tokenTemplate)
        .where(eq(tokenTemplate.id, input.templateId))
        .limit(1);

      if (!template) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: i18n.t(msg`Token template not found`),
        });
      }

      const metadata = normalizeTokenTemplateMetadata(template.metadata);
      metadata.description = template.description;
      // New instances inherit the template portrait until an instance override is saved.
      delete metadata.iconAssetId;
      const inventoryPortraits = getInventoryPortraitIds(metadata);
      const created = await retrySerializationFailure(() =>
        withMapBounds(input.mapId, async (tx, current) => {
          assertPlayMapPosition(
            current,
            input.posX,
            input.posY,
            getTokenGridSize(metadata)
          );
          if (inventoryPortraits.length) {
            await assertInventoryPortraits(
              tx,
              inventoryPortraits,
              auth.user.id,
              i18n.t(msg`Asset not found`),
              inArray(asset.id, inventoryPortraits)
            );
          }
          const [created] = await tx
            .insert(tokenInstance)
            .values({
              id: input.id,
              mapId: input.mapId,
              templateId: input.templateId,
              posX: input.posX,
              posY: input.posY,
              metadata,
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
        })
      );
      return created;
    }),
  moveMany: protectedProcedure
    .meta({
      openapi: { tags: ['Token'], method: 'POST', path: '/token/move-many' },
    })
    .input(tokenMoveManySchema)
    .mutation(async ({ ctx: { auth, i18n }, input }) => {
      const selectedMap = await getEditableMap(
        input.mapId,
        auth.user.id,
        i18n.t(msg`Only map owners, GMs, and players can move tokens`),
        true
      );
      await retrySerializationFailure(() =>
        withMapBounds(input.mapId, async (tx, current) => {
          const existing = await tx
            .select()
            .from(tokenInstance)
            .where(
              and(
                eq(tokenInstance.mapId, input.mapId),
                inArray(
                  tokenInstance.id,
                  input.tokens.map((token) => token.id)
                ),
                tokenVisibleThroughFog(selectedMap.role)
              )
            )
            .for('update');
          if (
            existing.length !== input.tokens.length ||
            existing.some(
              (token) =>
                !canActOnToken(
                  selectedMap.kind,
                  selectedMap.role,
                  token,
                  auth.user.id
                )
            )
          ) {
            throw new TRPCError({
              code: 'FORBIDDEN',
              message: i18n.t(msg`You cannot move this token`),
            });
          }
          for (const token of input.tokens) {
            const [updated] = await tx
              .update(tokenInstance)
              .set({
                posX: token.posX,
                posY: token.posY,
                modifiedBy: auth.user.id,
                version: sql`${tokenInstance.version} + 1`,
              })
              .where(
                and(
                  eq(tokenInstance.id, token.id),
                  eq(tokenInstance.mapId, input.mapId),
                  eq(tokenInstance.version, token.expectedVersion)
                )
              )
              .returning({
                id: tokenInstance.id,
                metadata: tokenInstance.metadata,
              });
            if (!updated) {
              throw tokenConflict(
                i18n.t(msg`This token changed elsewhere. Retry your edit.`)
              );
            }
            assertPlayMapPosition(
              current,
              token.posX,
              token.posY,
              getTokenGridSize(updated.metadata)
            );
          }
        })
      );
    }),
  update: protectedProcedure
    .meta({
      openapi: { tags: ['Token'], method: 'POST', path: '/token/update' },
    })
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
        if (
          !(await getTokenTemplateAccessRole(input.templateId, auth.user.id))
        ) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: i18n.t(msg`Token template not found`),
          });
        }
      }

      const iconAssetId = input.metadata?.iconAssetId;
      if (
        input.visibility !== undefined &&
        input.visibility !== existingToken.visibility &&
        selectedMap.role !== 'owner' &&
        selectedMap.role !== 'gm'
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message: i18n.t(
            msg`Only map owners and GMs can change token visibility`
          ),
        });
      }
      if (iconAssetId && iconAssetId !== existingToken.metadata.iconAssetId) {
        const [icon] = await db
          .select({ id: asset.id })
          .from(asset)
          .where(
            and(
              eq(asset.id, iconAssetId),
              eq(asset.createdBy, auth.user.id),
              eq(asset.type, 'image')
            )
          )
          .limit(1);
        if (!icon) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: i18n.t(msg`Asset not found`),
          });
        }
      }

      // Position/footprint edits need bounds checks; other edits only refresh session activity.
      const positionChanged =
        (input.posX !== undefined && input.posX !== existingToken.posX) ||
        (input.posY !== undefined && input.posY !== existingToken.posY) ||
        (input.metadata !== undefined &&
          input.metadata.gridSize !== existingToken.metadata.gridSize);
      const writeToken = async (tx: Pick<typeof db, 'select' | 'update'>) => {
        if (input.ownerId !== undefined) {
          if (selectedMap.kind !== 'play' || !selectedMap.sessionId) {
            throw new TRPCError({
              code: 'FORBIDDEN',
              message: i18n.t(
                msg`Token ownership can only be changed in sessions`
              ),
            });
          }
          await requireSessionAccess(
            tx,
            selectedMap.sessionId,
            auth.user.id,
            true
          );
          if (input.ownerId !== null) {
            const recipient = await requireSessionAccess(
              tx,
              selectedMap.sessionId,
              input.ownerId
            );
            if (recipient.role === 'viewer') {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: i18n.t(
                  msg`Only session players and GMs can own tokens`
                ),
              });
            }
          }
        }
        const portraitIds = getInventoryPortraitIds(input.metadata);
        if (portraitIds.length) {
          const retainedPortraits = getInventoryPortraitIds(
            existingToken.metadata
          );
          await assertInventoryPortraits(
            tx,
            portraitIds,
            auth.user.id,
            i18n.t(msg`Asset not found`),
            retainedPortraits.length
              ? inArray(asset.id, retainedPortraits)
              : undefined
          );
        }
        const [updated] = await tx
          .update(tokenInstance)
          .set({
            templateId: input.templateId,
            nameOverride: input.nameOverride,
            posX: input.posX,
            posY: input.posY,
            rotation: input.rotation,
            visibility: input.visibility,
            ownerId: input.ownerId,
            metadata: input.metadata,
            modifiedBy: auth.user.id,
            version: sql`${tokenInstance.version} + 1`,
          })
          .where(
            and(
              eq(tokenInstance.id, input.id),
              eq(tokenInstance.version, input.expectedVersion),
              selectedMap.kind === 'play' && selectedMap.role === 'player'
                ? and(
                    eq(tokenInstance.ownerId, auth.user.id),
                    eq(tokenInstance.visibility, 'public')
                  )
                : undefined,
              tokenVisibleThroughFog(selectedMap.role)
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
        ? await retrySerializationFailure(() =>
            withMapBounds(existingToken.mapId, async (tx, current) => {
              const updated = await writeToken(tx);
              assertPlayMapPosition(
                current,
                updated.posX,
                updated.posY,
                getTokenGridSize(updated.metadata)
              );
              return updated;
            })
          )
        : await withMapSessionActivity(existingToken.mapId, writeToken);
      return updated;
    }),
  delete: protectedProcedure
    .meta({
      openapi: { tags: ['Token'], method: 'POST', path: '/token/delete' },
    })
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

      const deleted = await retrySerializationFailure(() =>
        withMapBounds(existingToken.mapId, async (tx) => {
          const [deleted] = await tx
            .delete(tokenInstance)
            .where(
              and(
                eq(tokenInstance.id, input.id),
                eq(tokenInstance.version, input.expectedVersion),
                selectedMap.kind === 'play' && selectedMap.role === 'player'
                  ? and(
                      eq(tokenInstance.ownerId, auth.user.id),
                      eq(tokenInstance.visibility, 'public')
                    )
                  : undefined,
                tokenVisibleThroughFog(selectedMap.role)
              )
            )
            .returning();

          if (!deleted) {
            throw tokenConflict(
              i18n.t(msg`This token changed elsewhere. Retry your edit.`)
            );
          }
          return deleted;
        })
      );
      return deleted;
    }),
});
