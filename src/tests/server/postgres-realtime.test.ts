import { DbClient } from '@tanstack/react-db';
import { QueryClient } from '@tanstack/react-query';
import {
  createTRPCClient,
  createWSClient,
  localLink,
  wsLink,
  type TRPCClient,
} from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { expect, mock, test } from 'bun:test';
import { Client } from 'pg';
import superjson from 'superjson';

import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'PostgreSQL sync covers notes, template locks and session map switching',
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
    const userId = `realtime-${crypto.randomUUID()}`;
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
    mock.module('@/auth', () => ({
      auth: {
        api: {
          getSession: async () => ({
            user: { id: userId },
            session: {
              id: 'realtime-session',
              expiresAt: new Date(Date.now() + 60_000),
            },
          }),
        },
      },
    }));
    mock.module('nitro/h3', () => ({
      defineWebSocketHandler: (handler: unknown) => handler,
    }));
    mock.module('@/utils/server-env', () => ({
      serverEnv: { BETTER_AUTH_URL: 'https://app.example.test' },
    }));
    mock.module('@/utils/lingui/i18n.server', () => ({
      getI18n: () => ({ t: (message: string) => message }),
    }));
    mock.module('@/trpc/routers/map-read', () => ({
      getBackgroundUrl: () => {},
      getTileAssetUrls: () => {},
    }));
    mock.module('@/trpc/routers/token', () => ({
      resolveTokenIcons: () => {},
    }));
    mock.module('@/storage/minio', () => ({
      getPresignedUrl: () => '',
      getS3Key: () => undefined,
    }));

    const listener = await import('@/server/collection-sync-listener');
    const {
      startCollectionSync,
      stopCollectionSync,
      waitForCollectionSyncReady,
    } = listener;
    let listenerGate:
      | {
          entered: ReturnType<typeof Promise.withResolvers<void>>;
          release: ReturnType<typeof Promise.withResolvers<void>>;
        }
      | undefined;
    mock.module('@/server/collection-sync-listener', () => ({
      ...listener,
      waitForCollectionSyncReady: async () => {
        if (listenerGate) {
          listenerGate.entered.resolve();
          await listenerGate.release.promise;
        }
        return waitForCollectionSyncReady();
      },
    }));
    const { db } = await import('@/db');
    const { router } = await import('@/trpc/init');
    const { syncRouter } = await import('@/trpc/routers/sync');
    const { noteRouter } = await import('@/trpc/routers/note');
    const { tokenTemplateRouter } =
      await import('@/trpc/routers/token-template');
    const { sessionScreenRouter } =
      await import('@/trpc/routers/session-screen');
    const { getMapNotesCollection } = await import('@/collections/notes');
    const { refreshCollections } = await import('@/collections/sync');
    const { getTemplateLock, listTemplatePresence, listPresence } =
      await import('@/server/presence');
    const mapId = `map-${userId}`;
    const noteId = `note-${userId}`;
    const editorId = `editor-${userId}`;
    const templateId = `template-${userId}`;
    const sessionId = `session-${userId}`;
    const firstMapId = `first-${userId}`;
    const secondMapId = `second-${userId}`;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const dbClient = new DbClient();
    let subscription: { unsubscribe: () => void } | undefined;
    let templateSubscription: { unsubscribe: () => void } | undefined;
    let ownerTemplateSubscription: { unsubscribe: () => void } | undefined;
    let legacyTemplateSubscription: { unsubscribe: () => void } | undefined;
    let screenSubscription: { unsubscribe: () => void } | undefined;
    let ws: ReturnType<typeof createWSClient> | undefined;
    try {
      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $2, $3)',
        [userId, 'Realtime test', `${userId}@example.test`]
      );
      await sql.query(
        'INSERT INTO map (id, owner_id, name, width, height, chunk_size) VALUES ($1, $2, $3, 16, 16, 16)',
        [mapId, userId, 'Realtime test']
      );
      startCollectionSync();
      expect(await waitForCollectionSyncReady()).toBe(true);

      const app = router({
        sync: syncRouter,
        note: noteRouter,
        tokenTemplate: tokenTemplateRouter,
        sessionScreen: sessionScreenRouter,
      });
      mock.module('@/trpc/routers', () => ({ appRouter: app }));
      const handler = (await import('@/nitro/routes/api/trpc/ws'))
        .default as unknown as {
        open: (peer: unknown) => Promise<void>;
        message: (peer: unknown, event: unknown) => Promise<void>;
        close: (peer: unknown) => Promise<void>;
      };
      class LoopbackSocket extends EventTarget {
        static readonly CONNECTING = 0;
        static readonly OPEN = 1;
        static readonly CLOSING = 2;
        static readonly CLOSED = 3;
        readonly CONNECTING = 0;
        readonly OPEN = 1;
        readonly CLOSING = 2;
        readonly CLOSED = 3;
        readyState = LoopbackSocket.CONNECTING;
        binaryType = 'arraybuffer';
        private readonly peer = {
          context: {} as Record<string, unknown>,
          request: new Request('http://internal/api/trpc/ws', {
            headers: { origin: 'https://app.example.test' },
          }),
          send: (data: string) =>
            queueMicrotask(() =>
              this.dispatchEvent(new MessageEvent('message', { data }))
            ),
          close: () => this.close(),
        };
        constructor(_url: string | URL) {
          super();
          queueMicrotask(
            () =>
              void handler.open(this.peer).then(() => {
                this.readyState = LoopbackSocket.OPEN;
                this.dispatchEvent(new Event('open'));
              })
          );
        }
        send(data: string) {
          void handler.message(this.peer, { text: () => data });
        }
        close() {
          if (this.readyState === LoopbackSocket.CLOSED) return;
          this.readyState = LoopbackSocket.CLOSED;
          void handler.close(this.peer);
          this.dispatchEvent(new Event('close'));
        }
      }
      ws = createWSClient({
        url: 'ws://app.example.test/api/trpc/ws',
        WebSocket: LoopbackSocket as unknown as typeof WebSocket,
        lazy: { enabled: true, closeMs: 50 },
      });
      const wsClient = createTRPCClient<typeof app>({
        links: [wsLink({ client: ws, transformer: superjson })],
      });
      const client = createTRPCClient({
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
      const trpcClient = client as unknown as TRPCClient<AppRouter>;
      const trpc = createTRPCOptionsProxy<AppRouter>({
        client: trpcClient,
        queryClient,
      });
      const collection = getMapNotesCollection({
        mapId,
        userId,
        queryClient,
        dbClient,
        trpcClient,
      });
      await collection.preload();
      const ready = Promise.withResolvers<void>();
      const received = Promise.withResolvers<void>();
      subscription = wsClient.sync.listen.subscribe(
        { mapId, clientId: crypto.randomUUID() },
        {
          onData: (event) => {
            if (event.channel === null) ready.resolve();
            if (
              event.channel === RefetchChannel.mapNotes(mapId) &&
              event.key === noteId
            )
              void refreshCollections({
                event,
                currentMapId: mapId,
                userId,
                trpc,
                trpcClient,
                queryClient,
                dbClient,
              }).then(received.resolve, received.reject);
          },
          onError: received.reject,
        }
      );
      await ready.promise;
      await sql.query(
        'INSERT INTO note (id, map_id, owner_id, visibility, content) VALUES ($1, $2, $3, $4, $5)',
        [
          noteId,
          mapId,
          userId,
          'players',
          { text: 'created through PostgreSQL' },
        ]
      );
      await received.promise;
      expect(collection.get(noteId)?.content.text).toBe(
        'created through PostgreSQL'
      );
      const edit = collection.update(noteId, (draft) => {
        draft.content.text = 'edited through tRPC';
      });
      await edit.when('settled');
      const saved = await sql.query<{ content: { text: string } }>(
        'SELECT content FROM note WHERE id = $1',
        [noteId]
      );
      expect(saved.rows[0]?.content.text).toBe('edited through tRPC');

      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $2, $3)',
        [editorId, 'Editor', `${editorId}@example.test`]
      );
      await sql.query(
        'INSERT INTO token_template (id, name, created_by) VALUES ($1, $2, $3)',
        [templateId, 'Test template', userId]
      );
      await sql.query(
        'INSERT INTO token_template_member (template_id, user_id, role) VALUES ($1, $2, $3)',
        [templateId, editorId, 'editor']
      );
      const editorClient = createTRPCClient({
        links: [
          localLink({
            router: app,
            transformer: superjson,
            createContext: async () =>
              ({
                auth: {
                  user: { id: editorId },
                  session: { expiresAt: new Date(Date.now() + 60_000) },
                },
                i18n: { t: (message: string) => message },
              }) as never,
          }),
        ],
      });
      const clientId = crypto.randomUUID();
      const templateReady = Promise.withResolvers<void>();
      templateSubscription = editorClient.sync.listen.subscribe(
        { templateId, clientId },
        {
          onData: (event) => {
            if (event.channel === null) templateReady.resolve();
          },
          onError: templateReady.reject,
        }
      );
      await templateReady.promise;
      await editorClient.sync.setTemplateEditing.mutate({
        templateId,
        clientId,
        expectedVersion: 1,
        editing: true,
        fields: ['name'],
      });
      expect(getTemplateLock(templateId, userId)).toBe(editorId);
      const ownerClientId = crypto.randomUUID();
      const ownerReady = Promise.withResolvers<void>();
      const ownerSawLock = Promise.withResolvers<void>();
      const ownerSawRelease = Promise.withResolvers<void>();
      ownerTemplateSubscription = wsClient.sync.listen.subscribe(
        { templateId, clientId: ownerClientId },
        {
          onData: (event) => {
            if (event.channel === null) ownerReady.resolve();
            const editor = event.templatePresence?.find(
              (peer) => peer.userId === editorId
            );
            if (editor?.editing) ownerSawLock.resolve();
            if (editor && !editor.editing) ownerSawRelease.resolve();
          },
          onError: (error) => {
            ownerReady.reject(error);
            ownerSawLock.reject(error);
            ownerSawRelease.reject(error);
          },
        }
      );
      await ownerReady.promise;
      await ownerSawLock.promise;
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.sync.setTemplateEditing.mutate({
          templateId,
          clientId: ownerClientId,
          expectedVersion: 1,
          editing: true,
          fields: [],
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.tokenTemplate.delete.mutate({ id: templateId })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      await client.tokenTemplate.share.mutate({
        templateId,
        userIds: [editorId],
        role: 'viewer',
      });
      await ownerSawRelease.promise;
      const deadline = Date.now() + 2_000;
      while (getTemplateLock(templateId, userId)) {
        if (Date.now() > deadline)
          throw new Error('Editing lock was not released after role change');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(listTemplatePresence(templateId)[0]?.editing).toBe(false);
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        editorClient.sync.setTemplateEditing.mutate({
          templateId,
          clientId,
          editing: true,
          fields: [],
        })
      ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
      const updatedTemplate = await client.tokenTemplate.upsert.mutate({
        id: templateId,
        name: 'Saved template',
        public: false,
        expectedVersion: 1,
      });
      expect(updatedTemplate.version).toBe(2);
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.sync.setTemplateEditing.mutate({
          templateId,
          clientId: ownerClientId,
          expectedVersion: 1,
          editing: true,
          fields: [],
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.tokenTemplate.upsert.mutate({
          id: templateId,
          name: 'Old draft',
          public: false,
          expectedVersion: 1,
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      const competing = await Promise.allSettled([
        client.tokenTemplate.upsert.mutate({
          id: templateId,
          name: 'First save',
          public: false,
          expectedVersion: 2,
        }),
        client.tokenTemplate.upsert.mutate({
          id: templateId,
          name: 'Second save',
          public: false,
          expectedVersion: 2,
        }),
      ]);
      expect(
        competing.filter((result) => result.status === 'fulfilled')
      ).toHaveLength(1);
      expect(
        competing.filter((result) => result.status === 'rejected')
      ).toHaveLength(1);
      await sql.query('UPDATE token_template SET name = $1 WHERE id = $2', [
        'External edit',
        templateId,
      ]);
      const version = await sql.query<{ version: number }>(
        'SELECT version FROM token_template WHERE id = $1',
        [templateId]
      );
      expect(version.rows[0]?.version).toBe(4);
      expect(
        (await client.tokenTemplate.delete.mutate({ id: templateId }))?.id
      ).toBe(templateId);
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.tokenTemplate.upsert.mutate({
          id: templateId,
          name: 'Draft after deletion',
          public: false,
          expectedVersion: 4,
        })
      ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
      const deleted = await sql.query(
        'SELECT id FROM token_template WHERE id = $1',
        [templateId]
      );
      expect(deleted.rowCount).toBe(0);
      const legacyId = `legacy-${templateId}`;
      const legacyCreated = await client.tokenTemplate.upsert.mutate({
        id: legacyId,
        name: 'Legacy create',
        public: false,
      });
      const legacyUpdated = await client.tokenTemplate.upsert.mutate({
        id: legacyId,
        name: 'Legacy update',
        public: false,
      });
      expect(legacyCreated.version).toBe(1);
      expect(legacyUpdated.version).toBe(2);
      const legacyReady = Promise.withResolvers<void>();
      const legacyClientId = crypto.randomUUID();
      legacyTemplateSubscription = client.sync.listen.subscribe(
        { templateId: legacyId, clientId: legacyClientId },
        {
          onData: (event) => {
            if (event.channel === null) legacyReady.resolve();
          },
          onError: legacyReady.reject,
        }
      );
      await legacyReady.promise;
      await client.sync.setTemplateEditing.mutate({
        templateId: legacyId,
        clientId: legacyClientId,
        expectedVersion: 2,
        editing: true,
        fields: ['name'],
      });
      expect(getTemplateLock(legacyId, editorId)).toBe(userId);
      await sql.query(
        "UPDATE token_template SET name = 'External' WHERE id = $1",
        [legacyId]
      );
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.sync.setTemplateEditing.mutate({
          templateId: legacyId,
          clientId: legacyClientId,
          expectedVersion: 2,
          editing: true,
          fields: ['name'],
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      await client.sync.setTemplateEditing.mutate({
        templateId: legacyId,
        clientId: legacyClientId,
        expectedVersion: 2,
        editing: false,
        fields: [],
      });
      expect(getTemplateLock(legacyId, editorId)).toBeUndefined();
      const created = await client.tokenTemplate.upsert.mutate({
        name: 'New template',
        public: false,
      });
      expect(created.version).toBe(1);
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        client.tokenTemplate.upsert.mutate({
          name: 'Version without ID',
          public: false,
          expectedVersion: 1,
        })
      ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });

      await sql.query(
        "INSERT INTO game_session (id, owner_id, name, expires_at) VALUES ($1, $2, $3, now() + interval '1 hour')",
        [sessionId, userId, 'Test session']
      );
      await sql.query(
        'INSERT INTO session_member (session_id, user_id, role) VALUES ($1, $2, $3)',
        [sessionId, userId, 'owner']
      );
      for (const id of [firstMapId, secondMapId]) {
        await sql.query(
          'INSERT INTO map (id, owner_id, name, kind, session_id, width, height, chunk_size) VALUES ($1, $2, $3, $4, $5, 16, 16, 16)',
          [id, userId, 'Session map', 'play', sessionId]
        );
      }
      await sql.query(
        'UPDATE game_session SET current_map_id = $1 WHERE id = $2',
        [firstMapId, sessionId]
      );
      const screenReady = Promise.withResolvers<void>();
      const screenSwitched = Promise.withResolvers<void>();
      screenSubscription = wsClient.sessionScreen.listen.subscribe(
        { sessionId, clientId: crypto.randomUUID() },
        {
          onData: (event) => {
            if (event.channel === null) screenReady.resolve();
            if (
              event.channel === RefetchChannel.sessionDiscovery &&
              listPresence(secondMapId).includes(userId)
            )
              screenSwitched.resolve();
          },
          onError: (error) => {
            screenReady.reject(error);
            screenSwitched.reject(error);
          },
        }
      );
      await screenReady.promise;
      expect(listPresence(firstMapId)).toContain(userId);
      await sql.query(
        'UPDATE game_session SET current_map_id = $1 WHERE id = $2',
        [secondMapId, sessionId]
      );
      await screenSwitched.promise;
      const switchDeadline = Date.now() + 2_000;
      while (!listPresence(secondMapId).includes(userId)) {
        if (Date.now() > switchDeadline)
          throw new Error('Session presence did not move to the new map');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      expect(listPresence(firstMapId)).not.toContain(userId);

      screenSubscription.unsubscribe();
      const leaveDeadline = Date.now() + 2_000;
      while (listPresence(secondMapId).includes(userId)) {
        if (Date.now() > leaveDeadline)
          throw new Error('Session presence did not leave after unsubscribe');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      await stopCollectionSync();
      await sql.query(
        'UPDATE game_session SET current_map_id = $1 WHERE id = $2',
        [firstMapId, sessionId]
      );
      listenerGate = {
        entered: Promise.withResolvers<void>(),
        release: Promise.withResolvers<void>(),
      };
      const initialScreen = Promise.withResolvers<void>();
      screenSubscription = wsClient.sessionScreen.listen.subscribe(
        { sessionId, clientId: crypto.randomUUID() },
        {
          onData: (event) => {
            if (event.channel === null) initialScreen.resolve();
          },
          onError: initialScreen.reject,
        }
      );
      await listenerGate.entered.promise;
      expect(listPresence(firstMapId)).toContain(userId);
      await sql.query(
        'UPDATE game_session SET current_map_id = $1 WHERE id = $2',
        [secondMapId, sessionId]
      );
      listenerGate.release.resolve();
      await initialScreen.promise;
      expect(listPresence(firstMapId)).not.toContain(userId);
      expect(listPresence(secondMapId)).toContain(userId);

      screenSubscription.unsubscribe();
      const secondLeaveDeadline = Date.now() + 2_000;
      while (listPresence(secondMapId).includes(userId)) {
        if (Date.now() > secondLeaveDeadline)
          throw new Error('Session presence did not leave after unsubscribe');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      listenerGate = {
        entered: Promise.withResolvers<void>(),
        release: Promise.withResolvers<void>(),
      };
      const denied = Promise.withResolvers<{
        code?: string;
        message: string;
      }>();
      screenSubscription = wsClient.sessionScreen.listen.subscribe(
        { sessionId, clientId: crypto.randomUUID() },
        {
          onData: () => denied.resolve({ message: 'unexpected snapshot' }),
          onError: (error) =>
            denied.resolve({ code: error.data?.code, message: error.message }),
        }
      );
      await listenerGate.entered.promise;
      await sql.query(
        "UPDATE game_session SET expires_at = now() - interval '1 second' WHERE id = $1",
        [sessionId]
      );
      listenerGate.release.resolve();
      expect(await denied.promise).toMatchObject({ code: 'FORBIDDEN' });
      expect(listPresence(secondMapId)).not.toContain(userId);
    } finally {
      listenerGate?.release.resolve();
      subscription?.unsubscribe();
      ws?.close();
      templateSubscription?.unsubscribe();
      ownerTemplateSubscription?.unsubscribe();
      legacyTemplateSubscription?.unsubscribe();
      screenSubscription?.unsubscribe();
      await dbClient.cleanup();
      queryClient.clear();
      await stopCollectionSync();
      await sql.query('DELETE FROM "user" WHERE id = $1', [userId]);
      await sql.query('DELETE FROM "user" WHERE id = $1', [editorId]);
      await db.$client.end();
      await sql.end();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousDirectUrl === undefined)
        delete process.env.DATABASE_URL_UNPOOLED;
      else process.env.DATABASE_URL_UNPOOLED = previousDirectUrl;
    }
  },
  10_000
);
