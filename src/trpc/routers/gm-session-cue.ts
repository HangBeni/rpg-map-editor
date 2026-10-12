import { TRPCError } from '@trpc/server';
import { and, eq, sql, type SQL } from 'drizzle-orm';

import { db } from '@/db';
import { asset, gmHelperNote, gmSessionCue } from '@/db/schema';
import {
  gmCueAudioControlSchema,
  gmCueClearVisualSchema,
  gmCueShowMediaSchema,
  gmCueShowTextSchema,
  gmSessionIdSchema,
} from '@/db/schemas/gm-session-cue/validation';
import { lockSession, requireSessionAccess } from '@/db/session-access';
import { removeUnusedGmHelperAsset } from '@/server/asset-lifecycle';
import { publishCollectionChange } from '@/server/collection-sync';
import { getPresignedUrl, getS3Key } from '@/storage/minio';
import { getNoteReadingText } from '@/utils/note-markdown';
import { RefetchChannel } from '@/utils/refetch-channels';

import { protectedProcedure, router } from '../init';

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type CueValues = Omit<
  typeof gmSessionCue.$inferInsert,
  'id' | 'revision' | 'updatedAt' | 'startedAt'
> & {
  startedAt?: Date | SQL | null;
};
type NoteSelection = { helperNoteId: string; expectedRevision: number };

const playbackPosition = sql<number>`least(86400000, ${gmSessionCue.positionMs} +
  CASE WHEN ${gmSessionCue.status} = 'playing' AND ${gmSessionCue.startedAt} IS NOT NULL
  THEN greatest(0, extract(epoch FROM (statement_timestamp() - ${gmSessionCue.startedAt})) * 1000)
  ELSE 0 END)::integer`;

async function writeCue(tx: Transaction, values: CueValues) {
  const content = {
    helperNoteId: null,
    textBody: null,
    assetId: null,
    altText: null,
    status: 'playing' as const,
    positionMs: 0,
    startedAt: null,
    ...values,
  };
  await tx
    .insert(gmSessionCue)
    .values(content)
    .onConflictDoUpdate({
      target: [gmSessionCue.sessionId, gmSessionCue.slot],
      set: {
        ...content,
        revision: sql`${gmSessionCue.revision} + 1`,
        updatedAt: sql`statement_timestamp()`,
      },
    });
}

async function changeCue(
  sessionId: string,
  userId: string,
  change: (tx: Transaction, mapId: string) => Promise<void>
) {
  const { mapId, retiredAssets } = await db.transaction(async (tx) => {
    const { session } = await lockSession(tx, sessionId, userId, true);
    if (!session.currentMapId)
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'The session has no current map',
      });
    const previousAssets = await tx
      .select({ id: gmSessionCue.assetId })
      .from(gmSessionCue)
      .where(eq(gmSessionCue.sessionId, sessionId));
    await change(tx, session.currentMapId);
    const currentAssets = await tx
      .select({ id: gmSessionCue.assetId })
      .from(gmSessionCue)
      .where(eq(gmSessionCue.sessionId, sessionId));
    const retained = new Set(currentAssets.map(({ id }) => id));
    return {
      mapId: session.currentMapId,
      retiredAssets: previousAssets.filter(({ id }) => id && !retained.has(id)),
    };
  });
  publishCollectionChange(RefetchChannel.mapGmPresentation(mapId));
  publishCollectionChange(RefetchChannel.sessionDiscovery);
  await Promise.all(
    retiredAssets.map(({ id }) => removeUnusedGmHelperAsset(id))
  );
}

async function currentNote(
  tx: Transaction,
  mapId: string,
  input: NoteSelection,
  kind: 'text' | 'image' | 'audio'
) {
  const [note] = await tx
    .select()
    .from(gmHelperNote)
    .where(
      and(
        eq(gmHelperNote.id, input.helperNoteId),
        eq(gmHelperNote.mapId, mapId)
      )
    );
  if (!note || note.kind !== kind) throw new TRPCError({ code: 'NOT_FOUND' });
  if (note.revision !== input.expectedRevision)
    throw new TRPCError({
      code: 'CONFLICT',
      message: 'The note changed; close and reopen it before presenting.',
    });
  return note;
}

async function presentMedia(
  sessionId: string,
  userId: string,
  input: NoteSelection,
  kind: 'image' | 'audio'
) {
  await changeCue(sessionId, userId, async (tx, mapId) => {
    const note = await currentNote(tx, mapId, input, kind);
    if (!note.assetId) throw new TRPCError({ code: 'NOT_FOUND' });
    await writeCue(tx, {
      sessionId,
      mapId,
      slot: kind === 'image' ? 'visual' : 'audio',
      kind,
      helperNoteId: note.id,
      assetId: note.assetId,
      altText: kind === 'image' ? note.altText : null,
      startedAt: kind === 'audio' ? sql`statement_timestamp()` : null,
    });
  });
}

async function mediaUrl(assetId: string | null) {
  if (!assetId) return null;
  const [row] = await db
    .select({ url: asset.url })
    .from(asset)
    .where(eq(asset.id, assetId));
  const key = row && getS3Key(row.url);
  return key ? getPresignedUrl(key) : null;
}

export const gmSessionCueRouter = router({
  getState: protectedProcedure
    .input(gmSessionIdSchema)
    .query(async ({ ctx, input }) => {
      const access = await requireSessionAccess(
        db,
        input.sessionId,
        ctx.auth.user.id
      );
      const mapId = access.session.currentMapId;
      const expiresInMs = access.expiresInMs;
      if (!mapId || access.role === 'viewer')
        return { mapId: mapId ?? null, expiresInMs, visual: null, audio: null };
      const rows = await db
        .select({ cue: gmSessionCue, positionMs: playbackPosition })
        .from(gmSessionCue)
        .where(
          and(
            eq(gmSessionCue.sessionId, input.sessionId),
            eq(gmSessionCue.mapId, mapId)
          )
        );
      const visual = rows.find(
        ({ cue }) => cue.slot === 'visual' && cue.status !== 'cleared'
      )?.cue;
      const audio = rows.find(
        ({ cue }) =>
          cue.slot === 'audio' &&
          cue.kind === 'audio' &&
          cue.status !== 'cleared'
      );
      const [visualUrl, audioUrl] = await Promise.all([
        visual?.kind === 'image' ? mediaUrl(visual.assetId) : null,
        audio ? mediaUrl(audio.cue.assetId) : null,
      ]);
      // Explicit projections: private note IDs, titles, descriptions and positions never leave this query.
      return {
        mapId,
        expiresInMs,
        visual:
          visual &&
          (visual.kind === 'text' || (visual.kind === 'image' && visualUrl))
            ? {
                id: visual.id,
                revision: visual.revision,
                kind: visual.kind,
                textBody: visual.kind === 'text' ? visual.textBody : null,
                altText: visual.kind === 'image' ? visual.altText : null,
                url: visualUrl,
              }
            : null,
        audio:
          audio && audioUrl
            ? {
                id: audio.cue.id,
                revision: audio.cue.revision,
                status: audio.cue.status,
                positionMs: audio.positionMs,
                url: audioUrl,
              }
            : null,
      };
    }),
  showText: protectedProcedure
    .input(gmCueShowTextSchema)
    .mutation(({ ctx, input }) =>
      changeCue(input.sessionId, ctx.auth.user.id, async (tx, mapId) => {
        const note = await currentNote(tx, mapId, input, 'text');
        const body =
          input.selectionBasis === 'reading-v1'
            ? getNoteReadingText(note.textBody ?? '')
            : (note.textBody ?? '');
        const textBody = body.slice(input.selectionStart, input.selectionEnd);
        if (
          input.selectionStart >= input.selectionEnd ||
          input.selectionEnd > body.length ||
          textBody.length > 4000 ||
          !textBody.trim()
        )
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Select between 1 and 4,000 characters to show.',
          });
        await writeCue(tx, {
          sessionId: input.sessionId,
          mapId,
          slot: 'visual',
          kind: 'text',
          helperNoteId: note.id,
          textBody,
        });
      })
    ),
  showImage: protectedProcedure
    .input(gmCueShowMediaSchema)
    .mutation(({ ctx, input }) =>
      presentMedia(input.sessionId, ctx.auth.user.id, input, 'image')
    ),
  playAudio: protectedProcedure
    .input(gmCueShowMediaSchema)
    .mutation(({ ctx, input }) =>
      presentMedia(input.sessionId, ctx.auth.user.id, input, 'audio')
    ),
  clearVisual: protectedProcedure
    .input(gmCueClearVisualSchema)
    .mutation(({ ctx, input }) =>
      changeCue(input.sessionId, ctx.auth.user.id, async (tx, mapId) => {
        const [current] = await tx
          .select()
          .from(gmSessionCue)
          .where(
            and(
              eq(gmSessionCue.sessionId, input.sessionId),
              eq(gmSessionCue.slot, 'visual')
            )
          );
        if (
          !current ||
          current.revision !== input.expectedRevision ||
          current.mapId !== mapId
        )
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'The visual changed; retry with the current presentation.',
          });
        await writeCue(tx, {
          sessionId: input.sessionId,
          mapId,
          slot: 'visual',
          kind: 'cleared',
          status: 'cleared',
        });
      })
    ),
  controlAudio: protectedProcedure
    .input(gmCueAudioControlSchema)
    .mutation(({ ctx, input }) =>
      changeCue(input.sessionId, ctx.auth.user.id, async (tx, mapId) => {
        const [current] = await tx
          .select({ cue: gmSessionCue, positionMs: playbackPosition })
          .from(gmSessionCue)
          .where(
            and(
              eq(gmSessionCue.sessionId, input.sessionId),
              eq(gmSessionCue.slot, 'audio')
            )
          );
        if (
          !current ||
          current.cue.kind !== 'audio' ||
          current.cue.mapId !== mapId
        )
          throw new TRPCError({ code: 'NOT_FOUND' });
        if (current.cue.revision !== input.expectedRevision)
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Audio changed; retry with the current controls.',
          });
        const stopped = input.action === 'stop';
        await writeCue(tx, {
          sessionId: input.sessionId,
          mapId,
          slot: 'audio',
          kind: stopped ? 'cleared' : 'audio',
          helperNoteId: stopped ? null : current.cue.helperNoteId,
          assetId: stopped ? null : current.cue.assetId,
          status: stopped
            ? 'cleared'
            : input.action === 'pause'
              ? 'paused'
              : 'playing',
          positionMs: stopped ? 0 : current.positionMs,
          startedAt:
            input.action === 'resume' ? sql`statement_timestamp()` : null,
        });
      })
    ),
});
