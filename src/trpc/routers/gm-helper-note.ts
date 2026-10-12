import { TRPCError } from '@trpc/server';
import { and, eq, sql } from 'drizzle-orm';

import { db } from '@/db';
import { getMapAccessRole } from '@/db/access';
import { withMapBounds } from '@/db/map-bounds';
import { asset, gmHelperNote, gmSessionCue, type map } from '@/db/schema';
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
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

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
  tx: Transaction,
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

async function assertAttachableAsset(
  tx: Transaction,
  assetId: string,
  expectedType: 'image' | 'audio',
  mapId: string,
  userId: string
) {
  const [row] = await tx
    .select({ type: asset.type, createdBy: asset.createdBy })
    .from(asset)
    .where(eq(asset.id, assetId))
    .for('key share');
  if (!row || row.type !== expectedType)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Invalid helper media',
    });
  if (row.createdBy === userId) return;
  const [reference] = await tx
    .select({ id: gmHelperNote.id })
    .from(gmHelperNote)
    .where(
      and(eq(gmHelperNote.mapId, mapId), eq(gmHelperNote.assetId, assetId))
    )
    .limit(1);
  if (!reference)
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Media is not available to this GM',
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
    .input(gmHelperNoteCreateSchema)
    .output(gmHelperNoteSchema)
    .mutation(async ({ ctx, input }) => {
      await requireGm(input.mapId, ctx.auth.user.id);
      const created = await withMapBounds(
        input.mapId,
        async (tx, selectedMap) => {
          await assertSessionGm(tx, selectedMap, ctx.auth.user.id);
          assertPosition(selectedMap, input.posX, input.posY);
          if (input.kind !== 'text' && input.assetId)
            await assertAttachableAsset(
              tx,
              input.assetId,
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
              assetId: input.kind === 'text' ? null : input.assetId,
              altText: input.kind === 'image' ? (input.altText ?? null) : null,
            })
            .returning();
          if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
          return row;
        },
        () => false
      );
      publishCollectionChange(
        RefetchChannel.mapGmHelpers(input.mapId),
        created.id
      );
      return created;
    }),
  update: protectedProcedure
    .input(gmHelperNoteUpdateSchema)
    .output(gmHelperNoteSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await findNote(input.id);
      await requireGm(existing.mapId, ctx.auth.user.id);
      if (input.expectedRevision !== existing.revision) noteConflict();
      // Validate the complete content with the same rules as creation.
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
      const updated = await withMapBounds(
        existing.mapId,
        async (tx, selectedMap) => {
          await assertSessionGm(tx, selectedMap, ctx.auth.user.id);
          // Resizing may leave a scroll off-map. Content edits must still work.
          if (input.data.posX !== undefined || input.data.posY !== undefined)
            assertPosition(selectedMap, next.posX, next.posY);
          if (next.kind !== 'text' && next.assetId)
            await assertAttachableAsset(
              tx,
              next.assetId,
              next.kind,
              existing.mapId,
              ctx.auth.user.id
            );
          const [row] = await tx
            .update(gmHelperNote)
            .set({
              ...input.data,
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
      );
      publishCollectionChange(
        RefetchChannel.mapGmHelpers(existing.mapId),
        updated.id
      );
      if (existing.assetId !== updated.assetId)
        await removeUnusedGmHelperAsset(existing.assetId);
      return updated;
    }),
  delete: protectedProcedure
    .input(gmHelperNoteDeleteSchema)
    .mutation(async ({ ctx, input }) => {
      const existing = await findNote(input.id);
      await requireGm(existing.mapId, ctx.auth.user.id);
      const retiredCueAssets = await withMapBounds(
        existing.mapId,
        async (tx, selectedMap) => {
          await assertSessionGm(tx, selectedMap, ctx.auth.user.id);
          const cueAssets = await tx
            .select({ id: gmSessionCue.assetId })
            .from(gmSessionCue)
            .where(eq(gmSessionCue.helperNoteId, input.id));
          await tx
            .update(gmSessionCue)
            .set({
              kind: 'cleared',
              status: 'cleared',
              textBody: null,
              assetId: null,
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
          return cueAssets.map(({ id }) => id);
        },
        () => false
      );
      publishCollectionChange(
        RefetchChannel.mapGmHelpers(existing.mapId),
        input.id
      );
      publishCollectionChange(RefetchChannel.mapGmPresentation(existing.mapId));
      await Promise.all(
        [...new Set([existing.assetId, ...retiredCueAssets])].map(
          removeUnusedGmHelperAsset
        )
      );
      return input.id;
    }),
  getMedia: protectedProcedure
    .input(gmHelperNoteMediaSchema)
    .query(async ({ ctx, input }) => {
      const note = await findNote(input.id);
      await requireGm(note.mapId, ctx.auth.user.id);
      if (!note.assetId) throw new TRPCError({ code: 'NOT_FOUND' });
      const [media] = await db
        .select({ url: asset.url })
        .from(asset)
        .where(eq(asset.id, note.assetId));
      const key = media && getS3Key(media.url);
      if (!key) throw new TRPCError({ code: 'NOT_FOUND' });
      return { url: await getPresignedUrl(key) };
    }),
});
