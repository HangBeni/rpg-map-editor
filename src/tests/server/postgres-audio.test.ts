import { createTRPCClient, localLink } from '@trpc/client';
import { expect, mock, test } from 'bun:test';
import { Client } from 'pg';
import superjson from 'superjson';

import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';
import { RefetchChannel } from '@/utils/refetch-channels';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'shared audio waits for player tabs and rejects stale readiness',
  async () => {
    if (!testUrl) throw new Error('REALTIME_TEST_DATABASE_URL is required');
    const sql = new Client({ connectionString: testUrl });
    await sql.connect();
    const database = await sql.query<{ name: string }>(
      'SELECT current_database() AS name'
    );
    if (!database.rows[0]?.name.endsWith('_test')) {
      await sql.end();
      throw new Error('The realtime test database name must end with _test');
    }
    const previousUrl = process.env.DATABASE_URL;
    const previousDirectUrl = process.env.DATABASE_URL_UNPOOLED;
    process.env.DATABASE_URL = testUrl;
    process.env.DATABASE_URL_UNPOOLED = testUrl;
    try {
      const { dbEnv } = await import('@/utils/db-env');
      assertRealtimeTestConnections(testUrl, dbEnv);
    } catch (error) {
      await sql.end();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousDirectUrl === undefined)
        delete process.env.DATABASE_URL_UNPOOLED;
      else process.env.DATABASE_URL_UNPOOLED = previousDirectUrl;
      throw error;
    }
    mock.module('@lingui/core/macro', () => ({
      t: (strings: TemplateStringsArray) => strings.join(''),
      msg: (strings: TemplateStringsArray) => strings.join(''),
    }));
    mock.module('@/auth', () => ({ auth: {} }));
    mock.module('@/utils/lingui/i18n.server', () => ({
      getI18n: () => ({ t: (message: string) => message }),
    }));
    mock.module('@/storage/minio', () => ({
      getS3Key: () => 'audio',
      getPresignedUrl: async () => 'https://example.test/audio',
    }));
    mock.module('@/server/asset-lifecycle', () => ({
      removeUnusedGmHelperAsset: async () => {},
    }));
    const { db } = await import('@/db');
    const { router } = await import('@/trpc/init');
    const { syncRouter } = await import('@/trpc/routers/sync');
    const { gmSessionCueRouter } =
      await import('@/trpc/routers/gm-session-cue');
    const {
      startCollectionSync,
      stopCollectionSync,
      waitForCollectionSyncReady,
    } = await import('@/server/collection-sync-listener');
    const { audioReadiness } = await import('@/server/presence');

    const id = `audio-${crypto.randomUUID()}`;
    const playerId = `player-${id}`;
    const firstTab = crypto.randomUUID();
    const secondTab = crypto.randomUUID();
    const subscriptions: Array<{ unsubscribe: () => void }> = [];
    const waitUntil = async (condition: () => boolean) => {
      const deadline = Date.now() + 2_000;
      while (!condition()) {
        if (Date.now() > deadline)
          throw new Error('Timed out waiting for audio sync');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    try {
      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2), ($3, $3, $4)',
        [id, `${id}@example.test`, playerId, `${playerId}@example.test`]
      );
      await sql.query(
        "INSERT INTO game_session (id, owner_id, name, expires_at) VALUES ($1, $1, 'Session', now() + interval '1 day')",
        [id]
      );
      await sql.query(
        "INSERT INTO session_member (session_id, user_id, role) VALUES ($1, $1, 'owner'), ($1, $2, 'player')",
        [id, playerId]
      );
      await sql.query(
        "INSERT INTO map (id, owner_id, name, width, height, chunk_size, kind, session_id) VALUES ($1, $1, 'Map', 16, 16, 16, 'play', $1)",
        [id]
      );
      await sql.query(
        'UPDATE game_session SET current_map_id = $1 WHERE id = $1',
        [id]
      );
      await sql.query(
        "INSERT INTO asset (id, type, url, created_by) VALUES ($1, 'audio', 'audio', $1)",
        [id]
      );
      await sql.query(
        "INSERT INTO gm_helper_note (id, map_id, created_by, name, kind, asset_id, pos_x, pos_y) VALUES ($1, $1, $1, 'Audio', 'audio', $1, 0, 0)",
        [id]
      );
      startCollectionSync();
      expect(await waitForCollectionSyncReady()).toBe(true);
      const app = router({
        sync: syncRouter,
        gmSessionCue: gmSessionCueRouter,
      });
      const client = (userId: string) =>
        createTRPCClient({
          links: [
            localLink({
              router: app,
              transformer: superjson,
              createContext: async () =>
                ({
                  auth: {
                    user: { id: userId },
                    session: { expiresAt: new Date(Date.now() + 60_000) },
                  },
                  i18n: { t: (message: string) => message },
                }) as never,
            }),
          ],
        });
      const gm = client(id);
      const player = client(playerId);
      let presentationEvents = 0;
      const barrier = Promise.withResolvers<void>();
      const subscribe = async (who: typeof gm, clientId: string) => {
        const ready = Promise.withResolvers<void>();
        const subscription = who.sync.listen.subscribe(
          { mapId: id, clientId },
          {
            onData: (event) => {
              if (event.channel === null) ready.resolve();
              if (who === gm && event.key === 'audio-test-barrier')
                barrier.resolve();
              if (
                who === gm &&
                event.channel === RefetchChannel.mapGmPresentation(id)
              )
                presentationEvents++;
            },
            onError: ready.reject,
          }
        );
        subscriptions.push(subscription);
        await ready.promise;
        return subscription;
      };
      await subscribe(gm, crypto.randomUUID());
      await subscribe(player, firstTab);
      const second = await subscribe(player, secondTab);
      await sql.query('SELECT public.notify_collection_change($1, $2)', [
        RefetchChannel.mapGmPresentation(id),
        'audio-test-barrier',
      ]);
      await barrier.promise;
      presentationEvents = 0;
      await gm.gmSessionCue.playAudio.mutate({
        sessionId: id,
        helperNoteId: id,
        expectedRevision: 1,
      });
      await waitUntil(() => presentationEvents > 0);
      let state = await gm.gmSessionCue.getState.query({ sessionId: id });
      expect(state.audio?.status).toBe('waiting');
      expect(state.audio?.readiness).toEqual({ total: 2, ready: 0 });
      const revision = state.audio!.revision;
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        gm.gmSessionCue.controlAudio.mutate({
          sessionId: id,
          expectedRevision: revision,
          action: 'start',
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        player.gmSessionCue.audioReady.mutate({
          sessionId: id,
          clientId: crypto.randomUUID(),
          expectedRevision: revision,
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      await player.gmSessionCue.audioReady.mutate({
        sessionId: id,
        clientId: firstTab,
        expectedRevision: revision,
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      expect(state.audio?.readiness).toEqual({ total: 2, ready: 1 });
      second.unsubscribe();
      await waitUntil(
        () => audioReadiness(id, revision, [playerId]).total === 1
      );
      await gm.gmSessionCue.controlAudio.mutate({
        sessionId: id,
        expectedRevision: revision,
        action: 'start',
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      expect(state.audio?.status).toBe('playing');

      await subscribe(player, secondTab);
      await gm.gmSessionCue.playAudio.mutate({
        sessionId: id,
        helperNoteId: id,
        expectedRevision: 1,
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      const nextRevision = state.audio!.revision;
      await player.gmSessionCue.audioReady.mutate({
        sessionId: id,
        clientId: firstTab,
        expectedRevision: revision,
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      expect(state.audio?.readiness).toEqual({ total: 2, ready: 0 });
      await player.gmSessionCue.audioReady.mutate({
        sessionId: id,
        clientId: firstTab,
        expectedRevision: nextRevision,
      });
      await player.gmSessionCue.audioReady.mutate({
        sessionId: id,
        clientId: secondTab,
        expectedRevision: nextRevision,
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      expect(state.audio?.status).toBe('playing');

      await gm.gmSessionCue.playAudio.mutate({
        sessionId: id,
        helperNoteId: id,
        expectedRevision: 1,
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        player.gmSessionCue.controlAudio.mutate({
          sessionId: id,
          expectedRevision: state.audio!.revision,
          action: 'force',
        })
      ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
      await gm.gmSessionCue.controlAudio.mutate({
        sessionId: id,
        expectedRevision: state.audio!.revision,
        action: 'force',
      });
      state = await gm.gmSessionCue.getState.query({ sessionId: id });
      expect(state.audio?.status).toBe('playing');
    } finally {
      subscriptions.forEach((subscription) => subscription.unsubscribe());
      await stopCollectionSync();
      await sql.query('DELETE FROM "user" WHERE id IN ($1, $2)', [
        id,
        playerId,
      ]);
      await sql.query('DELETE FROM asset WHERE id = $1', [id]);
      await db.$client.end();
      await sql.end();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousDirectUrl === undefined)
        delete process.env.DATABASE_URL_UNPOOLED;
      else process.env.DATABASE_URL_UNPOOLED = previousDirectUrl;
    }
  },
  15_000
);
