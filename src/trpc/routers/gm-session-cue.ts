import { TRPCError } from '@trpc/server';
import { and, eq, sql, type SQL } from 'drizzle-orm';

import { db, type DbTransaction } from '@/db';
import {
  gmHelperNote,
  gmSessionCue,
  sessionMember,
  gameSession,
} from '@/db/schema';
import {
  gmCueAudioControlSchema,
  gmCueAudioReadySchema,
  gmCueClearVisualSchema,
  gmCueNavigateImageSchema,
  gmCueShowMediaSchema,
  gmCueShowTextSchema,
  gmSessionIdSchema,
} from '@/db/schemas/gm-session-cue/validation';
import { lockSession, requireSessionAccess } from '@/db/session-access';
import { removeUnusedGmHelperAsset } from '@/server/asset-lifecycle';
import { resolveGmMediaUrls } from '@/server/gm-helper-media';
import { audioReadiness, setAudioReady } from '@/server/presence';
import { getNoteReadingText } from '@/utils/note-markdown';

import { protectedProcedure, router } from '../init';

type CueValues = Omit<
  typeof gmSessionCue.$inferInsert,
  'id' | 'revision' | 'updatedAt' | 'startedAt'
> & {
  startedAt?: Date | SQL | null;
};
type CueRow = typeof gmSessionCue.$inferSelect;
type NoteSelection = { helperNoteId: string; expectedRevision: number };

const playbackPosition = sql<number>`least(86400000, ${gmSessionCue.positionMs} +
  CASE WHEN ${gmSessionCue.status} = 'playing' AND ${gmSessionCue.startedAt} IS NOT NULL
  THEN greatest(0, extract(epoch FROM (statement_timestamp() - ${gmSessionCue.startedAt})) * 1000)
  ELSE 0 END)::integer`;

// shortcut: readiness uses process-local presence; use shared peer leases before multi-instance audio.
async function getAudioReadiness(
  connection: Pick<typeof db, 'select'>,
  sessionId: string,
  mapId: string,
  revision: number
) {
  const members = await connection
    .select({ userId: sessionMember.userId })
    .from(sessionMember)
    .where(
      and(
        eq(sessionMember.sessionId, sessionId),
        eq(sessionMember.role, 'player')
      )
    );
  return audioReadiness(
    mapId,
    revision,
    members.map((member) => member.userId)
  );
}

async function writeCue(tx: DbTransaction, values: CueValues) {
  const content = {
    helperNoteId: null,
    textBody: null,
    assetId: null,
    imageAssetIds: [] as string[],
    imageIndex: 0,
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

async function collectCueAssetIds(tx: DbTransaction, sessionId: string) {
  const rows = await tx
    .select({
      assetId: gmSessionCue.assetId,
      imageAssetIds: gmSessionCue.imageAssetIds,
    })
    .from(gmSessionCue)
    .where(eq(gmSessionCue.sessionId, sessionId));
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.assetId) ids.add(row.assetId);
    for (const id of row.imageAssetIds) ids.add(id);
  }
  return ids;
}

async function changeCue(
  sessionId: string,
  userId: string,
  change: (tx: DbTransaction, mapId: string) => Promise<void>
) {
  const { retiredAssets } = await db.transaction(async (tx) => {
    const { session } = await lockSession(tx, sessionId, userId, true);
    if (!session.currentMapId)
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'The session has no current map',
      });
    const previousAssets = await collectCueAssetIds(tx, sessionId);
    await change(tx, session.currentMapId);
    const currentAssets = await collectCueAssetIds(tx, sessionId);
    return {
      retiredAssets: [...previousAssets].filter((id) => !currentAssets.has(id)),
    };
  });
  await Promise.all(retiredAssets.map((id) => removeUnusedGmHelperAsset(id)));
}

async function currentNote(
  tx: DbTransaction,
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
    if (kind === 'image') {
      if (!note.imageAssetIds.length)
        throw new TRPCError({ code: 'NOT_FOUND' });
      await writeCue(tx, {
        sessionId,
        mapId,
        slot: 'visual',
        kind,
        helperNoteId: note.id,
        imageAssetIds: note.imageAssetIds,
        imageIndex: 0,
        altText: note.altText,
        startedAt: null,
      });
    } else {
      if (!note.assetId) throw new TRPCError({ code: 'NOT_FOUND' });
      const { total } = await getAudioReadiness(tx, sessionId, mapId, 0);
      await writeCue(tx, {
        sessionId,
        mapId,
        slot: 'audio',
        kind,
        helperNoteId: note.id,
        assetId: note.assetId,
        altText: null,
        status: total ? 'waiting' : 'playing',
        startedAt: total ? null : sql`statement_timestamp()`,
      });
    }
  });
}

// Explicit projections: private note IDs, titles, descriptions and positions never leave this query.
function projectVisual(
  cue: CueRow | undefined,
  images: (string | null)[] | null
) {
  if (!cue) return null;
  if (cue.kind === 'text')
    return {
      id: cue.id,
      revision: cue.revision,
      kind: cue.kind,
      textBody: cue.textBody,
      altText: null,
      url: null,
      images: null,
      imageIndex: 0,
    };
  if (cue.kind === 'image' && images?.length)
    return {
      id: cue.id,
      revision: cue.revision,
      kind: cue.kind,
      textBody: null,
      altText: cue.altText,
      url: images[cue.imageIndex] ?? null,
      images,
      imageIndex: cue.imageIndex,
    };
  return null;
}

function projectAudio(
  row: { cue: CueRow; positionMs: number } | undefined,
  url: string | null,
  readiness: { total: number; ready: number } | null
) {
  if (!row || !url) return null;
  return {
    id: row.cue.id,
    revision: row.cue.revision,
    // The row lookup above excludes 'cleared' cues.
    status: row.cue.status as 'waiting' | 'playing' | 'paused',
    positionMs: row.positionMs,
    url,
    readiness,
  };
}

export const gmSessionCueRouter = router({
  getState: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'GET',
        path: '/gm-session-cue/get-state',
      },
    })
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
      const [visualImages, audioUrl] = await Promise.all([
        visual?.kind === 'image'
          ? resolveGmMediaUrls(visual.imageAssetIds)
          : null,
        audio
          ? resolveGmMediaUrls([audio.cue.assetId]).then(([url]) => url ?? null)
          : null,
      ]);
      const readiness = audio
        ? await getAudioReadiness(
            db,
            input.sessionId,
            mapId,
            audio.cue.revision
          )
        : null;
      // Explicit projections: private note fields never leave this query.
      return {
        mapId,
        expiresInMs,
        visual: projectVisual(visual, visualImages),
        audio: projectAudio(audio, audioUrl, readiness),
      };
    }),
  showText: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/show-text',
      },
    })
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
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/show-image',
      },
    })
    .input(gmCueShowMediaSchema)
    .mutation(({ ctx, input }) =>
      presentMedia(input.sessionId, ctx.auth.user.id, input, 'image')
    ),
  playAudio: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/play-audio',
      },
    })
    .input(gmCueShowMediaSchema)
    .mutation(({ ctx, input }) =>
      presentMedia(input.sessionId, ctx.auth.user.id, input, 'audio')
    ),
  navigateImage: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/navigate-image',
      },
    })
    .input(gmCueNavigateImageSchema)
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
          current.kind !== 'image' ||
          current.mapId !== mapId ||
          current.revision !== input.expectedRevision
        )
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'The visual changed; retry with the current presentation.',
          });
        const count = current.imageAssetIds.length;
        if (count < 2) return;
        const delta = input.direction === 'next' ? 1 : -1;
        const nextIndex = (current.imageIndex + delta + count) % count;
        await writeCue(tx, {
          sessionId: input.sessionId,
          mapId,
          slot: 'visual',
          kind: 'image',
          helperNoteId: current.helperNoteId,
          imageAssetIds: current.imageAssetIds,
          imageIndex: nextIndex,
          altText: current.altText,
        });
      })
    ),
  clearVisual: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/clear-visual',
      },
    })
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
  audioReady: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/audio-ready',
      },
    })
    .input(gmCueAudioReadySchema)
    .mutation(async ({ ctx, input }) => {
      await db.transaction(async (tx) => {
        await tx
          .select({ id: gameSession.id })
          .from(gameSession)
          .where(eq(gameSession.id, input.sessionId))
          .for('update');
        const access = await requireSessionAccess(
          tx,
          input.sessionId,
          ctx.auth.user.id
        );
        if (access.role === 'viewer' || !access.session.currentMapId)
          throw new TRPCError({ code: 'FORBIDDEN' });
        const [cue] = await tx
          .select()
          .from(gmSessionCue)
          .where(
            and(
              eq(gmSessionCue.sessionId, input.sessionId),
              eq(gmSessionCue.slot, 'audio'),
              eq(gmSessionCue.mapId, access.session.currentMapId)
            )
          );
        if (!cue || cue.kind !== 'audio')
          throw new TRPCError({ code: 'NOT_FOUND' });
        // Readiness can race the final acknowledgement that starts playback.
        if (cue.status !== 'waiting' || cue.revision !== input.expectedRevision)
          return;
        if (
          !setAudioReady(
            cue.mapId,
            ctx.auth.user.id,
            input.clientId,
            cue.revision
          )
        )
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Reconnect to the map before enabling audio.',
          });
        const readiness = await getAudioReadiness(
          tx,
          input.sessionId,
          cue.mapId,
          cue.revision
        );
        if (readiness.ready === readiness.total) {
          await tx
            .update(gmSessionCue)
            .set({
              status: 'playing',
              startedAt: sql`statement_timestamp()`,
              revision: sql`${gmSessionCue.revision} + 1`,
              updatedAt: sql`statement_timestamp()`,
            })
            .where(
              and(
                eq(gmSessionCue.id, cue.id),
                eq(gmSessionCue.revision, cue.revision)
              )
            );
        }
      });
    }),
  controlAudio: protectedProcedure
    .meta({
      openapi: {
        tags: ['GM Session Cue'],
        method: 'POST',
        path: '/gm-session-cue/control-audio',
      },
    })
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
        if (
          current.cue.status === 'waiting' &&
          ['pause', 'resume'].includes(input.action)
        )
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Audio is waiting for listeners.',
          });
        if (input.action === 'start') {
          if (current.cue.status !== 'waiting')
            throw new TRPCError({ code: 'CONFLICT' });
          const readiness = await getAudioReadiness(
            tx,
            input.sessionId,
            mapId,
            current.cue.revision
          );
          if (readiness.ready !== readiness.total)
            throw new TRPCError({
              code: 'CONFLICT',
              message: 'Some listeners have not enabled audio yet.',
            });
        }
        if (input.action === 'seek' && input.positionMs === undefined)
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Choose a playback position.',
          });
        const stopped = input.action === 'stop';
        const status = stopped
          ? 'cleared'
          : input.action === 'pause'
            ? 'paused'
            : ['start', 'force', 'resume'].includes(input.action) ||
                (input.action === 'restart' && current.cue.status !== 'waiting')
              ? 'playing'
              : current.cue.status;
        const positionMs =
          stopped || input.action === 'restart'
            ? 0
            : input.action === 'seek'
              ? input.positionMs!
              : current.positionMs;
        await writeCue(tx, {
          sessionId: input.sessionId,
          mapId,
          slot: 'audio',
          kind: stopped ? 'cleared' : 'audio',
          helperNoteId: stopped ? null : current.cue.helperNoteId,
          assetId: stopped ? null : current.cue.assetId,
          status,
          positionMs,
          startedAt: status === 'playing' ? sql`statement_timestamp()` : null,
        });
      })
    ),
});
