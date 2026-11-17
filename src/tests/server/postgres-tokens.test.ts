import { DbClient } from '@tanstack/react-db';
import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, localLink, type TRPCClient } from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { expect, mock, test } from 'bun:test';
import { Client } from 'pg';
import superjson from 'superjson';

import {
  mapPresenceKey,
  templateCollectionKey,
} from '@/collections/query-keys';
import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'token notifications reconcile collections, stale moves and visibility',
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
    const restoreEnvironment = () => {
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousDirectUrl === undefined)
        delete process.env.DATABASE_URL_UNPOOLED;
      else process.env.DATABASE_URL_UNPOOLED = previousDirectUrl;
    };
    process.env.DATABASE_URL = testUrl;
    process.env.DATABASE_URL_UNPOOLED = testUrl;
    try {
      const { dbEnv } = await import('@/utils/db-env');
      assertRealtimeTestConnections(testUrl, dbEnv);
    } catch (error) {
      await sql.end();
      restoreEnvironment();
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
      getS3Key: () => undefined,
      getPresignedUrl: async () => '',
    }));
    const { db } = await import('@/db');
    const { router } = await import('@/trpc/init');
    const { syncRouter } = await import('@/trpc/routers/sync');
    const { tokenRouter } = await import('@/trpc/routers/token');
    const { noteRouter } = await import('@/trpc/routers/note');
    const { getMapTokenInstancesCollection } =
      await import('@/collections/token-instances');
    const { getMapNotesCollection } = await import('@/collections/notes');
    const { clearRevokedCollections, refreshCollections } =
      await import('@/collections/sync');
    const {
      startCollectionSync,
      stopCollectionSync,
      waitForCollectionSyncReady,
    } = await import('@/server/collection-sync-listener');
    const id = `tokens-${crypto.randomUUID()}`;
    const playerId = `player-${id}`;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const dbClient = new DbClient();
    let subscription: { unsubscribe: () => void } | undefined;
    let refreshError: unknown;
    let suspendRefresh = false;
    let accessRevoked = false;
    const waitUntil = async (condition: () => boolean) => {
      const deadline = Date.now() + 2_000;
      while (!condition()) {
        if (refreshError) throw refreshError;
        if (Date.now() > deadline)
          throw new Error('Timed out waiting for token refresh');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    try {
      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2), ($3, $3, $4)',
        [id, `${id}@example.test`, playerId, `${playerId}@example.test`]
      );
      await sql.query(
        "INSERT INTO map (id, owner_id, name, width, height, chunk_size) VALUES ($1, $1, 'Map', 16, 16, 16)",
        [id]
      );
      await sql.query(
        "INSERT INTO map_member (map_id, user_id, role) VALUES ($1, $2, 'player')",
        [id, playerId]
      );
      await sql.query(
        "INSERT INTO token_template (id, name, created_by) VALUES ($1, 'Token', $1)",
        [id]
      );
      await sql.query(
        'INSERT INTO token_instance (id, map_id, template_id, owner_id) VALUES ($1, $1, $1, $1)',
        [id]
      );
      const visibleNoteId = `visible-${id}`;
      const privateNoteId = `private-${id}`;
      await sql.query(
        "INSERT INTO note (id, map_id, owner_id, visibility, content) VALUES ($1, $3, $3, 'players', $4), ($2, $3, $3, 'gm_only', $5)",
        [
          visibleNoteId,
          privateNoteId,
          id,
          { text: 'Shared' },
          { text: 'Private' },
        ]
      );
      startCollectionSync();
      expect(await waitForCollectionSyncReady()).toBe(true);
      const app = router({
        sync: syncRouter,
        token: tokenRouter,
        note: noteRouter,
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
                    user: { id: userId, isAnonymous: false },
                    session: { expiresAt: new Date(Date.now() + 60_000) },
                  },
                  i18n: { t: (message: string) => message },
                }) as never,
            }),
          ],
        });
      const owner = client(id);
      const player = client(playerId);
      const trpcClient = player as unknown as TRPCClient<AppRouter>;
      const trpc = createTRPCOptionsProxy<AppRouter>({
        client: trpcClient,
        queryClient,
      });
      const collection = getMapTokenInstancesCollection({
        mapId: id,
        userId: playerId,
        trpcClient,
        queryClient,
        dbClient,
      });
      const notes = getMapNotesCollection({
        mapId: id,
        userId: playerId,
        trpcClient,
        queryClient,
        dbClient,
      });
      await collection.preload();
      await notes.preload();
      expect(collection.get(id)?.version).toBe(1);
      expect(notes.has(visibleNoteId)).toBe(true);
      expect(notes.has(privateNoteId)).toBe(false);
      const ready = Promise.withResolvers<void>();
      subscription = player.sync.listen.subscribe(
        { mapId: id, clientId: crypto.randomUUID() },
        {
          onData: (event) => {
            if (event.channel === null) ready.resolve();
            if (
              !suspendRefresh &&
              (event.channel === null ||
                event.channel === RefetchChannel.mapTokens(id) ||
                event.channel === RefetchChannel.mapNotes(id))
            ) {
              void refreshCollections({
                event,
                currentMapId: id,
                userId: playerId,
                trpc,
                trpcClient,
                queryClient,
                dbClient,
              }).catch((error) => {
                refreshError = error;
              });
            }
          },
          onError: (error) => {
            if (error.data?.code === 'FORBIDDEN') {
              void clearRevokedCollections({
                userId: playerId,
                mapId: id,
                trpc,
                queryClient,
                dbClient,
              }).then(
                () => {
                  accessRevoked = true;
                },
                (cause) => {
                  refreshError = cause;
                }
              );
              return;
            }
            refreshError = error;
            ready.reject(error);
          },
        }
      );
      await ready.promise;
      await owner.token.moveMany.mutate({
        mapId: id,
        tokens: [{ id, expectedVersion: 1, posX: 2, posY: 0 }],
      });
      await waitUntil(() => collection.get(id)?.version === 2);
      expect(collection.get(id)?.posX).toBe(2);

      const move = collection.update(id, (draft) => {
        draft.posX = 3;
      });
      await move.when('settled');
      expect(collection.get(id)?.version).toBe(3);
      expect(
        (
          await sql.query<{ pos_x: number }>(
            'SELECT pos_x FROM token_instance WHERE id = $1',
            [id]
          )
        ).rows[0]?.pos_x
      ).toBe(3);

      suspendRefresh = true;
      await stopCollectionSync();
      await collection.refresh();
      await sql.query(
        'UPDATE token_instance SET pos_x = 4, version = version + 1 WHERE id = $1',
        [id]
      );
      const stale = collection.update(id, (draft) => {
        draft.posX = 5;
      });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(stale.when('settled')).rejects.toThrow();
      expect(collection.get(id)?.posX).toBe(3);
      suspendRefresh = false;
      startCollectionSync();
      expect(await waitForCollectionSyncReady()).toBe(true);
      await waitUntil(() => collection.get(id)?.version === 4);
      expect(collection.get(id)?.posX).toBe(4);

      await owner.token.update.mutate({
        id,
        expectedVersion: 4,
        visibility: 'hidden',
      });
      await waitUntil(() => !collection.has(id));
      expect(
        (await owner.token.getForMap.query({ mapId: id, id }))?.visibility
      ).toBe('hidden');
      await owner.token.update.mutate({
        id,
        expectedVersion: 5,
        visibility: 'public',
      });
      await waitUntil(() => collection.get(id)?.version === 6);
      const denied = collection.delete(id);
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(denied.when('settled')).rejects.toThrow();
      expect(collection.has(id)).toBe(true);
      await owner.token.delete.mutate({ id, expectedVersion: 6 });
      await waitUntil(() => !collection.has(id));

      await owner.note.update.mutate({
        id: visibleNoteId,
        data: { visibility: 'gm_only' },
      });
      await waitUntil(() => !notes.has(visibleNoteId));
      expect(
        (await owner.note.getForMap.query({ mapId: id, id: visibleNoteId }))
          ?.content.text
      ).toBe('Shared');
      await owner.note.update.mutate({
        id: visibleNoteId,
        data: { visibility: 'players' },
      });
      await waitUntil(() => notes.has(visibleNoteId));
      const revokedTokenId = `revoked-${id}`;
      await sql.query(
        'INSERT INTO token_instance (id, map_id, template_id, owner_id) VALUES ($1, $2, $2, $2)',
        [revokedTokenId, id]
      );
      await waitUntil(() => collection.has(revokedTokenId));
      queryClient.setQueryData(mapPresenceKey(playerId, id), [playerId]);
      queryClient.setQueryData(templateCollectionKey(playerId, id), ['cached']);
      await sql.query(
        'DELETE FROM map_member WHERE map_id = $1 AND user_id = $2',
        [id, playerId]
      );
      await waitUntil(() => accessRevoked);
      expect(await player.token.listForMap.query({ mapId: id })).toEqual([]);
      expect(await player.note.listForMap.query({ mapId: id })).toEqual([]);
      expect(collection.status).toBe('cleaned-up');
      expect(notes.status).toBe('cleaned-up');
      expect(
        queryClient.getQueryData(mapPresenceKey(playerId, id))
      ).toBeUndefined();
      expect(
        queryClient.getQueryData(['collection', 'tokens', playerId, id])
      ).toBeUndefined();
      expect(
        queryClient.getQueryData(['collection', 'notes', playerId, id])
      ).toBeUndefined();
      expect(
        queryClient.getQueryData(templateCollectionKey(playerId, id))
      ).toBeUndefined();

      const sessionId = `session-${id}`;
      const playMapId = `play-${id}`;
      const ownTokenId = `own-${id}`;
      const otherTokenId = `other-${id}`;
      await sql.query(
        "INSERT INTO game_session (id, owner_id, name, expires_at) VALUES ($1, $2, 'Session', now() + interval '1 day')",
        [sessionId, id]
      );
      await sql.query(
        "INSERT INTO session_member (session_id, user_id, role) VALUES ($1, $2, 'owner'), ($1, $3, 'player')",
        [sessionId, id, playerId]
      );
      await sql.query(
        "INSERT INTO map (id, owner_id, name, width, height, chunk_size, kind, session_id) VALUES ($1, $2, 'Play map', 16, 16, 16, 'play', $3)",
        [playMapId, id, sessionId]
      );
      await sql.query(
        'INSERT INTO token_instance (id, map_id, template_id, owner_id) VALUES ($1, $3, $4, $5), ($2, $3, $4, $4)',
        [ownTokenId, otherTokenId, playMapId, id, playerId]
      );
      await player.token.moveMany.mutate({
        mapId: playMapId,
        tokens: [{ id: ownTokenId, expectedVersion: 1, posX: 1, posY: 1 }],
      });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        player.token.moveMany.mutate({
          mapId: playMapId,
          tokens: [{ id: otherTokenId, expectedVersion: 1, posX: 1, posY: 1 }],
        })
      ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        player.token.delete.mutate({ id: otherTokenId, expectedVersion: 1 })
      ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
      await player.token.delete.mutate({ id: ownTokenId, expectedVersion: 2 });
      const remaining = await sql.query<{ id: string }>(
        'SELECT id FROM token_instance WHERE map_id = $1',
        [playMapId]
      );
      expect(remaining.rows).toEqual([{ id: otherTokenId }]);
    } finally {
      subscription?.unsubscribe();
      await dbClient.cleanup();
      queryClient.clear();
      await stopCollectionSync();
      await sql.query('DELETE FROM "user" WHERE id IN ($1, $2)', [
        id,
        playerId,
      ]);
      await db.$client.end();
      await sql.end();
      restoreEnvironment();
    }
  },
  15_000
);
