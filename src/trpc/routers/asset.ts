import { msg } from '@lingui/core/macro';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray, or, sql } from 'drizzle-orm';
import z from 'zod';

import { db } from '@/db';
import { getTokenTemplateAccessRole } from '@/db/access';
import { asset, tokenTemplate } from '@/db/schema';
import {
  assetDeleteSchema,
  assetRenameSchema,
} from '@/db/schemas/asset/validation';
import { gmHelperNote } from '@/db/schemas/gm-helper-note';
import { map } from '@/db/schemas/map';
import {
  isAssetReferenced,
  removeStoredObject,
} from '@/server/asset-lifecycle';
import { getInventoryPortraitIds } from '@/server/inventory-portraits';
import { getPresignedUrl, getObject, getS3Key } from '@/storage/minio';
import { getAssetCategory, type AssetCategory } from '@/utils/asset-category';

import { protectedProcedure, router } from '../init';
import { getReadableMapToken } from './token';

async function canReadInventoryPortrait(
  input: { id: string; templateId?: string; tokenId?: string; mapId?: string },
  userId: string
) {
  if (input.mapId && input.tokenId) {
    const token = await getReadableMapToken(input.mapId, input.tokenId, userId);
    return getInventoryPortraitIds(token?.metadata).includes(input.id);
  }
  if (
    input.templateId &&
    (await getTokenTemplateAccessRole(input.templateId, userId))
  ) {
    const [template] = await db
      .select({ metadata: tokenTemplate.metadata })
      .from(tokenTemplate)
      .where(eq(tokenTemplate.id, input.templateId))
      .limit(1);
    return getInventoryPortraitIds(template?.metadata).includes(input.id);
  }
  return false;
}

export type InventoryItem = {
  id: string;
  name: string | null;
  fileName: string;
  type: string;
  mimeType: string | null;
  category: AssetCategory[];
  previewUrl: string | null;
  createdAt: Date;
  mapName: string | null;
  width: number | null;
  depth: number | null;
  height: number | null;
  fillsX: boolean;
  fillsY: boolean;
};

export const assetRouter = router({
  list: protectedProcedure
    .meta({ openapi: { tags: ['Asset'], method: 'GET', path: '/asset/list' } })
    .query(async ({ ctx }) => {
      const rows = await db
        .select()
        .from(asset)
        .where(
          and(eq(asset.type, 'image'), eq(asset.createdBy, ctx.auth.user.id))
        )
        .orderBy(desc(asset.createdAt));

      return Promise.all(
        rows
          .filter((row) => !getAssetCategory(row.url).includes('gmHelper'))
          .map(async (row) => {
            const key = getS3Key(row.url);
            return {
              id: row.id,
              isDerived: key?.includes('_manipulation/') ?? false,
              mimeType: row.mimeType,
              previewUrl: key ? await getPresignedUrl(key) : null,
            };
          })
      );
    }),
  inventory: protectedProcedure
    .meta({
      openapi: { tags: ['Asset'], method: 'GET', path: '/asset/inventory' },
    })
    .query(async ({ ctx }): Promise<InventoryItem[]> => {
      const rows = await db
        .select()
        .from(asset)
        .where(eq(asset.createdBy, ctx.auth.user.id))
        .orderBy(desc(asset.createdAt));

      // GM helper assets are map-scoped; resolve which map each belongs to so the
      // inventory can show it next to the row.
      const gmHelperIds = rows
        .filter((r) => getAssetCategory(r.url).includes('gmHelper'))
        .map((r) => r.id);
      const mapNameByAsset = new Map<string, string>();
      if (gmHelperIds.length) {
        const notes = await db
          .select({
            assetId: gmHelperNote.assetId,
            imageAssetIds: gmHelperNote.imageAssetIds,
            mapId: gmHelperNote.mapId,
          })
          .from(gmHelperNote)
          .where(
            or(
              inArray(gmHelperNote.assetId, gmHelperIds),
              sql`${gmHelperNote.imageAssetIds} && ARRAY[${sql.join(
                gmHelperIds.map((id) => sql`${id}`),
                sql`, `
              )}]::text[]`
            )
          );
        const mapIds = [...new Set(notes.map((n) => n.mapId))];
        const maps = await db
          .select({ id: map.id, name: map.name })
          .from(map)
          .where(inArray(map.id, mapIds));
        const nameByMap = new Map(maps.map((m) => [m.id, m.name]));
        for (const note of notes) {
          const name = nameByMap.get(note.mapId);
          if (!name) continue;
          if (note.assetId && !mapNameByAsset.has(note.assetId))
            mapNameByAsset.set(note.assetId, name);
          for (const aid of note.imageAssetIds)
            if (!mapNameByAsset.has(aid)) mapNameByAsset.set(aid, name);
        }
      }

      return Promise.all(
        rows.map(async (row) => {
          const key = getS3Key(row.url);
          return {
            id: row.id,
            name: row.name,
            fileName: key?.split('/').pop() ?? row.id,
            type: row.type,
            mimeType: row.mimeType,
            category: getAssetCategory(row.url),
            previewUrl: key ? await getPresignedUrl(key) : null,
            createdAt: row.createdAt,
            mapName: mapNameByAsset.get(row.id) ?? null,
            width: row.width,
            depth: row.depth,
            height: row.height,
            fillsX: row.fillsX,
            fillsY: row.fillsY,
          };
        })
      );
    }),
  rename: protectedProcedure
    .meta({
      openapi: { tags: ['Asset'], method: 'POST', path: '/asset/rename' },
    })
    .input(assetRenameSchema)
    .mutation(async ({ ctx, input }) => {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, input.id))
        .for('update');
      if (!row || row.createdBy !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Asset not found`),
        });
      }
      await db
        .update(asset)
        .set({ name: input.name })
        .where(eq(asset.id, input.id));
      return input.id;
    }),
  remove: protectedProcedure
    .meta({
      openapi: { tags: ['Asset'], method: 'POST', path: '/asset/remove' },
    })
    .input(assetDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      const key = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(asset)
          .where(eq(asset.id, input.id))
          .for('update');
        if (!row || row.createdBy !== ctx.auth.user.id) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: ctx.i18n.t(msg`Asset not found`),
          });
        }
        if (await isAssetReferenced(tx, input.id)) {
          throw new TRPCError({
            code: 'CONFLICT',
            message: ctx.i18n.t(msg`This media is still in use`),
          });
        }
        await tx.delete(asset).where(eq(asset.id, input.id));
        return getS3Key(row.url);
      });
      if (key) await removeStoredObject(key);
      return input.id;
    }),
  getUrl: protectedProcedure
    .meta({
      openapi: { tags: ['Asset'], method: 'GET', path: '/asset/get-url' },
    })
    .input(
      assetDeleteSchema.extend({
        templateId: z.string().min(1).optional(),
        tokenId: z.string().min(1).optional(),
        mapId: z.string().min(1).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, input.id))
        .limit(1);
      if (
        !row ||
        (row.createdBy !== ctx.auth.user.id &&
          (row.type !== 'image' ||
            !(await canReadInventoryPortrait(input, ctx.auth.user.id))))
      ) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Asset not found`),
        });
      }
      const key = getS3Key(row.url);
      if (!key) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(msg`This asset is not stored in object storage`),
        });
      }
      return { url: await getPresignedUrl(key) };
    }),
  // Return the raw text of one of the caller's own text assets so the GM note
  // form can load a saved note into its body without a CORS-bound browser fetch.
  getTextContent: protectedProcedure
    .meta({
      openapi: {
        tags: ['Asset'],
        method: 'GET',
        path: '/asset/get-text-content',
      },
    })
    .input(assetDeleteSchema)
    .query(async ({ ctx, input }) => {
      const [row] = await db
        .select()
        .from(asset)
        .where(eq(asset.id, input.id))
        .limit(1);
      if (!row || row.createdBy !== ctx.auth.user.id) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: ctx.i18n.t(msg`Asset not found`),
        });
      }
      if (row.type !== 'text') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(msg`This asset is not a text note`),
        });
      }
      const key = getS3Key(row.url);
      if (!key) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: ctx.i18n.t(msg`This asset is not stored in object storage`),
        });
      }
      return (await getObject(key)).toString('utf-8');
    }),
});
