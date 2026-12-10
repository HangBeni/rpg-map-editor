import { TRPCError } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { assertPlayMapPosition, withMapBounds } from '@/db/map-bounds';
import { retrySerializationFailure } from '@/db/retry';
import { gmHelperNote, gmSessionCue, type map } from '@/db/schema';
import {
  gmHelperNoteCreateSchema,
  gmHelperNoteDeleteSchema,
  gmHelperNoteListSchema,
  gmHelperNoteMediaSchema,
  gmHelperNoteSchema,
  gmHelperNoteUpdateSchema,
} from '@/db/schemas/gm-helper-note/validation';
import { requireSessionAccess } from '@/db/session-access';
import { removeUnusedGmHelperAsset } from '@/server/asset-lifecycle';
import {
  assertAttachableGmMedia,
  resolveGmMediaUrls,
} from '@/server/gm-helper-media';

import { protectedProcedure, router } from '../init';

async function requireGm(mapId: string, userId: string) {
  const role = await getMapAccessRole(mapId, userId);
  if (role !== 'owner' && role !== 'gm')
    throw new TRPCError({ code: 'FORBIDDEN' });
}

async function findNote(id: string) {
  const [note] = await db
    .select()
    .from(gmHelperNote)
    .where(eq(gmHelperNote.id, id));
  if (!note) throw new TRPCError({ code: 'NOT_FOUND' });
  return note;
}

async function assertSessionGm(
  tx: DbTransaction,
  selectedMap: typeof map.$inferSelect,
  userId: string
) {
  if (selectedMap.kind === 'play' && selectedMap.sessionId)
    await requireSessionAccess(tx, selectedMap.sessionId, userId, true);
}

function assertPosition(
  selectedMap: typeof map.$inferSelect,
  x: number,
  y: number
) {
  assertPlayMapPosition(selectedMap, x, y);
  if (
    x < selectedMap.minX ||
    y < selectedMap.minY ||
    x >= selectedMap.minX + selectedMap.width ||
    y >= selectedMap.minY + selectedMap.height
  )
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Helper notes must be placed inside the current map bounds',
    });
}

function noteConflict(): never {
  throw new TRPCError({
    code: 'CONFLICT',
    message: 'note changed; close and reopen it before retrying.',
  });
}

export const gmHelperNoteRouter = router({
  listForMap: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Helper Note'],
        method: 'GET',
        path: '/gm-helper-note/list-for-map',
      },
    })
    .input(gmHelperNoteListSchema)
    .output(gmHelperNoteSchema.array())
    .query(async ({ ctx, input }) => {
      const role = await getMapAccessRole(input.mapId, ctx.auth.user.id);
      if (role !== 'owner' && role !== 'gm') return [];
      return db
        .select()
        .from(gmHelperNote)
        .where(eq(gmHelperNote.mapId, input.mapId))
        .orderBy(gmHelperNote.createdAt, gmHelperNote.id);
    }),
  create: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Helper Note'],
        method: 'POST',
        path: '/gm-helper-note/create',
      },
    })
    .input(gmHelperNoteCreateSchema)
    .output(gmHelperNoteSchema)
    .mutation(async ({ ctx, input }) => {
      await requireGm(input.mapId, ctx.auth.user.id);
      const created = await retrySerializationFailure(() =>
        withMapBounds(
          input.mapId,
          async (tx, selectedMap) => {
            await assertSessionGm(tx, selectedMap, ctx.auth.user.id);
            assertPosition(selectedMap, input.posX, input.posY);
            if (input.kind === 'image')
              await assertAttachableGmMedia(
                tx,
                input.imageAssetIds ?? [],
                'image',
                input.mapId,
                ctx.auth.user.id
              );
            else if (input.kind === 'audio' && input.assetId)
              await assertAttachableGmMedia(
                tx,
                [input.assetId],
                input.kind,
                input.mapId,
                ctx.auth.user.id
              );
            const [row] = await tx
              .insert(gmHelperNote)
              .values({
                ...input,
                createdBy: ctx.auth.user.id,
                textBody: input.kind === 'text' ? input.textBody : null,
                assetId:
                  input.kind === 'audio' ? (input.assetId ?? null) : null,
                imageAssetIds:
                  input.kind === 'image' ? (input.imageAssetIds ?? []) : [],
                altText:
                  input.kind === 'image' ? (input.altText ?? null) : null,
              })
              .returning();
            if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
            return row;
          },
          () => false
        )
      );
      return created;
    }),
  update: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Helper Note'],
        method: 'POST',
        path: '/gm-helper-note/update',
      },
    })
    .input(gmHelperNoteUpdateSchema)
    .output(gmHelperNoteSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await findNote(input.id);
      await requireGm(existing.mapId, ctx.auth.user.id);
      if (input.expectedRevision !== existing.revision) noteConflict();
      const content = gmHelperNoteCreateSchema.safeParse({
        ...existing,
        ...input.data,
      });
      if (!content.success)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Content must match the note type.',
          cause: content.error,
        });
      const next = content.data;
      const updated = await retrySerializationFailure(() =>
        withMapBounds(
          existing.mapId,
          async (tx, selectedMap) => {
            await assertSessionGm(tx, selectedMap, ctx.auth.user.id);
            // Resizing may leave a scroll off-map. Content edits must still work.
            if (input.data.posX !== undefined || input.data.posY !== undefined)
              assertPosition(selectedMap, next.posX, next.posY);
            if (next.kind === 'image')
              await assertAttachableGmMedia(
                tx,
                next.imageAssetIds ?? [],
                'image',
                existing.mapId,
                ctx.auth.user.id
              );
            else if (next.kind === 'audio' && next.assetId)
              await assertAttachableGmMedia(
                tx,
                [next.assetId],
                next.kind,
                existing.mapId,
                ctx.auth.user.id
              );
            const [row] = await tx
              .update(gmHelperNote)
              .set({
                ...input.data,
                imageAssetIds: input.data.imageAssetIds ?? [],
                revision: sql`${gmHelperNote.revision} + 1`,
              })
              .where(
                and(
                  eq(gmHelperNote.id, input.id),
                  eq(gmHelperNote.revision, input.expectedRevision)
                )
              )
              .returning();
            if (!row) noteConflict();
            return row;
          },
          () => false
        )
      );
      const before = [
        ...(existing.assetId ? [existing.assetId] : []),
        ...existing.imageAssetIds,
      ];
      const after = [
        ...(updated.assetId ? [updated.assetId] : []),
        ...updated.imageAssetIds,
      ];
      const removed = before.filter((id) => !after.includes(id));
      await Promise.all(removed.map((id) => removeUnusedGmHelperAsset(id)));
      return updated;
    }),
  delete: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Helper Note'],
        method: 'POST',
        path: '/gm-helper-note/delete',
      },
    })
    .input(gmHelperNoteDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await findNote(input.id);
      await requireGm(existing.mapId, ctx.auth.user.id);
      const retiredCueAssets = await retrySerializationFailure(() =>
        withMapBounds(
          existing.mapId,
          async (tx, selectedMap) => {
            await assertSessionGm(tx, selectedMap, ctx.auth.user.id);
            const cueAssets = await tx
              .select({
                assetId: gmSessionCue.assetId,
                imageAssetIds: gmSessionCue.imageAssetIds,
              })
              .from(gmSessionCue)
              .where(eq(gmSessionCue.helperNoteId, input.id));
            await tx
              .update(gmSessionCue)
              .set({
                kind: 'cleared',
                status: 'cleared',
                textBody: null,
                assetId: null,
                imageAssetIds: [],
                imageIndex: 0,
                altText: null,
                helperNoteId: null,
                startedAt: null,
                positionMs: 0,
                revision: sql`${gmSessionCue.revision} + 1`,
                updatedAt: sql`statement_timestamp()`,
              })
              .where(eq(gmSessionCue.helperNoteId, input.id));
            const [deleted] = await tx
              .delete(gmHelperNote)
              .where(
                and(
                  eq(gmHelperNote.id, input.id),
                  eq(gmHelperNote.revision, input.expectedRevision)
                )
              )
              .returning({ id: gmHelperNote.id });
            if (!deleted) noteConflict();
            const ids = new Set<string>();
            for (const row of cueAssets) {
              if (row.assetId) ids.add(row.assetId);
              for (const id of row.imageAssetIds) ids.add(id);
            }
            return [...ids];
          },
          () => false
        )
      );
      const allRetired = new Set([
        ...(existing.assetId ? [existing.assetId] : []),
        ...existing.imageAssetIds,
        ...retiredCueAssets,
      ]);
      await Promise.all(
        [...allRetired].filter(Boolean).map(removeUnusedGmHelperAsset)
      );
      return input.id;
    }),
  getMedia: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Helper Note'],
        method: 'GET',
        path: '/gm-helper-note/get-media',
      },
    })
    .input(gmHelperNoteMediaSchema)
    .query(async ({ ctx, input }) => {
      const note = await findNote(input.id);
      await requireGm(note.mapId, ctx.auth.user.id);
      if (note.kind === 'image') {
        const urls = await resolveGmMediaUrls(note.imageAssetIds);
        const images = urls.map((url) => ({
          url,
          altText: note.altText ?? null,
        }));
        return { images };
      }
      if (note.kind === 'audio') {
        const [url] = await resolveGmMediaUrls([note.assetId]);
        if (!url) throw new TRPCError({ code: 'NOT_FOUND' });
        return { url };
      }
      return { url: null };
    }),
});
