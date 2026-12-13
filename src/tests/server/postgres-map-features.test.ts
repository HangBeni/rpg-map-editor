import { DbClient } from '@tanstack/react-db';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { createTRPCClient, localLink, type TRPCClient } from '@trpc/client';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { expect, mock, test } from 'bun:test';
import superjson from 'superjson';

import {
  assertRealtimeTestConnections,
  connectRealtimeTestDb,
} from '@/tests/utils/realtime-test-db';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'map query observers receive fog, chunk and build-plan changes with role filtering',
  async () => {
    if (!testUrl) throw new Error('REALTIME_TEST_DATABASE_URL is required');
    const sql = await connectRealtimeTestDb(testUrl);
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
    const { router, mergeRouters } = await import('@/trpc/init');
    const { syncRouter } = await import('@/trpc/routers/sync');
    const { mapReadRouter } = await import('@/trpc/routers/map-read');
    const { mapFogRouter } = await import('@/trpc/routers/map-fog');
    const { billOfMaterialsRouter } =
      await import('@/trpc/routers/bill-of-materials');
    const { noteRouter } = await import('@/trpc/routers/note');
    const { tokenRouter } = await import('@/trpc/routers/token');
    const { refreshCollections } = await import('@/collections/sync');
    const {
      startCollectionSync,
      stopCollectionSync,
      waitForCollectionSyncReady,
    } = await import('@/server/collection-sync-listener');
    const id = `features-${crypto.randomUUID()}`;
    const gmId = `gm-${id}`;
    const playerId = `player-${id}`;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const dbClient = new DbClient();
    const subscriptions: Array<{ unsubscribe: () => void }> = [];
    const stopObservers: Array<() => void> = [];
    let refreshError: unknown;
    const waitUntil = async (condition: () => boolean) => {
      const deadline = Date.now() + 2_000;
      while (!condition()) {
        if (refreshError) throw refreshError;
        if (Date.now() > deadline)
          throw new Error('Timed out waiting for map query refresh');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    try {
      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2), ($3, $3, $4), ($5, $5, $6)',
        [
          id,
          `${id}@example.test`,
          gmId,
          `${gmId}@example.test`,
          playerId,
          `${playerId}@example.test`,
        ]
      );
      await sql.query(
        "INSERT INTO map (id, owner_id, name, width, height, chunk_size) VALUES ($1, $1, 'Map', 16, 16, 16)",
        [id]
      );
      await sql.query(
        "INSERT INTO map_member (map_id, user_id, role) VALUES ($1, $2, 'gm'), ($1, $3, 'player')",
        [id, gmId, playerId]
      );
      startCollectionSync();
      expect(await waitForCollectionSyncReady()).toBe(true);
      const app = router({
        sync: syncRouter,
        map: mergeRouters(mapReadRouter, mapFogRouter),
        billOfMaterials: billOfMaterialsRouter,
        note: noteRouter,
        token: tokenRouter,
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
      const gm = client(gmId);
      const player = client(playerId);
      const trpcClient = gm as unknown as TRPCClient<AppRouter>;
      const trpc = createTRPCOptionsProxy<AppRouter>({
        client: trpcClient,
        queryClient,
      });
      const mapOptions = trpc.map.getMapById.queryOptions({
        id,
        includeChunks: false,
      });
      const chunkOptions = trpc.map.getChunks.queryOptions({
        mapId: id,
        minX: 0,
        minY: 0,
        maxX: 0,
        maxY: 0,
      });
      const planOptions = trpc.billOfMaterials.get.queryOptions({ mapId: id });
      stopObservers.push(
        new QueryObserver(queryClient, mapOptions).subscribe(() => {}),
        new QueryObserver(queryClient, chunkOptions).subscribe(() => {}),
        new QueryObserver(queryClient, planOptions).subscribe(() => {})
      );
      await Promise.all([
        queryClient.query(mapOptions),
        queryClient.query(chunkOptions),
        queryClient.query(planOptions),
      ]);
      const initial = Promise.withResolvers<void>();
      subscriptions.push(
        gm.sync.listen.subscribe(
          { mapId: id, clientId: crypto.randomUUID() },
          {
            onData: (event) => {
              void refreshCollections({
                event,
                currentMapId: id,
                userId: gmId,
                trpc,
                trpcClient,
                queryClient,
                dbClient,
              }).then(
                () => {
                  if (event.channel === null) initial.resolve();
                },
                (error) => {
                  refreshError = error;
                  initial.reject(error);
                }
              );
            },
            onError: (error) => {
              refreshError = error;
              initial.reject(error);
            },
          }
        )
      );
      await initial.promise;
      const playerReady = Promise.withResolvers<void>();
      const playerBarrier = Promise.withResolvers<void>();
      const playerChannels: Array<string | null> = [];
      subscriptions.push(
        player.sync.listen.subscribe(
          { mapId: id, clientId: crypto.randomUUID() },
          {
            onData: (event) => {
              playerChannels.push(event.channel);
              if (event.channel === null) playerReady.resolve();
              if (event.key === 'feature-test-barrier') playerBarrier.resolve();
            },
            onError: playerReady.reject,
          }
        )
      );
      await playerReady.promise;
      await owner.map.saveFogGroup.mutate({
        mapId: id,
        name: 'Secret fog',
        tiles: ['1:1'],
      });
      await waitUntil(
        () =>
          queryClient
            .getQueryData(mapOptions.queryKey)
            ?.fogGroups.some((group) => group.name === 'Secret fog') === true
      );
      const playerMap = await player.map.getMapById.query({
        id,
        includeChunks: false,
      });
      expect(playerMap?.fogGroups[0]?.name).toBe('Fog');
      await owner.billOfMaterials.save.mutate({
        mapId: id,
        expectedVersion: 0,
        scale: 30,
        regions: [],
        pieces: [],
      });
      await waitUntil(
        () => queryClient.getQueryData(planOptions.queryKey)?.plan.version === 1
      );
      expect(queryClient.getQueryData(planOptions.queryKey)?.plan.scale).toBe(
        30
      );
      const browse = {
        search: id,
        filters: {
          parts: [],
          mode: 'partial' as const,
          includeModelMaps: false,
        },
      };
      expect(
        (await player.billOfMaterials.search.query(browse)).data.map(
          (row) => row.id
        )
      ).toContain(id);
      const outsider = client(`outside-${id}`);
      expect(
        (await outsider.billOfMaterials.search.query(browse)).data
      ).toHaveLength(0);
      await sql.query('UPDATE map SET public = true WHERE id = $1', [id]);
      expect(
        (await outsider.billOfMaterials.search.query(browse)).data.map(
          (row) => row.id
        )
      ).toContain(id);
      const model = {
        assetId: 'example-model',
        name: 'Model',
        y: 0,
        width: 1,
        length: 2,
        scale: 1,
        rotation: 0,
      };
      await sql.query(
        'UPDATE map_build_plan SET pieces = $2::jsonb WHERE map_id = $1',
        [
          id,
          JSON.stringify([
            { ...model, id: 'a', x: 0 },
            { ...model, id: 'b', x: 1 },
            { ...model, id: 'c', x: 2, width: 2, length: 1 },
            { ...model, id: 'd', x: 4, width: 2, length: 1 },
          ]),
        ]
      );
      expect(
        (await player.billOfMaterials.search.query(browse)).data
      ).toHaveLength(0);
      const modelMap = (
        await player.billOfMaterials.search.query({
          ...browse,
          filters: { ...browse.filters, includeModelMaps: true },
        })
      ).data[0];
      expect(modelMap?.lines).toHaveLength(0);
      expect(modelMap?.models).toEqual([
        {
          code: 'M1',
          name: 'Model',
          width: 1,
          length: 2,
          scale: 1,
          quantity: 4,
        },
      ]);
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        owner.billOfMaterials.save.mutate({
          mapId: id,
          expectedVersion: 0,
          scale: 40,
          regions: [],
          pieces: [],
        })
      ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
      // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
      await expect(
        player.billOfMaterials.get.query({ mapId: id })
      ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
      await sql.query('SELECT public.notify_collection_change($1, $2)', [
        RefetchChannel.mapTokens(id),
        'feature-test-barrier',
      ]);
      await playerBarrier.promise;
      expect(playerChannels).not.toContain(RefetchChannel.mapBuildPlan(id));
      await sql.query(
        "INSERT INTO map_chunk (map_id, chunk_x, chunk_y, layer, tiles) VALUES ($1, 0, 0, 'ground', $2)",
        [id, { '0:0': { kind: 'color', color: '#123456' } }]
      );
      await waitUntil(
        () =>
          queryClient.getQueryData(chunkOptions.queryKey)?.chunks.length === 1
      );
      expect(
        queryClient.getQueryData(chunkOptions.queryKey)?.chunks[0]?.tiles
      ).toEqual({ '0:0': { kind: 'color', color: '#123456' } });
      // The best match comes after the first server-side candidate batch.
      await sql.query(
        `INSERT INTO map (id, owner_id, name, width, height, chunk_size)
        SELECT $1 || '-rank-' || lpad(n::text,2,'0'), $1, 'Search fixture', 8, 8, 8
        FROM generate_series(1,33) n`,
        [id]
      );
      const panel = {
        shape: 'flat',
        width: 1,
        length: 1,
        height: null,
        x: 0,
        y: 0,
        cells: [],
        name: 'Panel',
        source: null,
        reason: '',
        disposition: 'included',
      };
      await sql.query(
        `INSERT INTO map_build_plan (map_id,scale,regions)
        SELECT id,25,CASE WHEN right(id,2)='33' THEN $2::jsonb ELSE $3::jsonb END
        FROM map WHERE owner_id=$1 AND id LIKE $1 || '-rank-%'`,
        [
          id,
          JSON.stringify([{ ...panel, id: 'a' }]),
          JSON.stringify([
            { ...panel, id: 'a' },
            { ...panel, id: 'b' },
          ]),
        ]
      );
      const ranked = {
        ...browse,
        search: `${id}-rank-`,
        limit: 1,
        filters: {
          ...browse.filters,
          mode: 'full' as const,
          parts: [
            {
              shape: 'flat' as const,
              quantity: 1,
            },
          ],
        },
      };
      const firstPage = await owner.billOfMaterials.search.query(ranked);
      expect(firstPage.data[0]?.id).toBe(`${id}-rank-33`);
      const secondPage = await owner.billOfMaterials.search.query({
        ...ranked,
        cursor: firstPage.nextCursor,
      });
      expect(secondPage.data[0]?.score).toBe(75);
    } finally {
      subscriptions.forEach((subscription) => subscription.unsubscribe());
      stopObservers.forEach((stop) => stop());
      await dbClient.cleanup();
      queryClient.clear();
      await stopCollectionSync();
      await sql.query('DELETE FROM "user" WHERE id IN ($1, $2, $3)', [
        id,
        gmId,
        playerId,
      ]);
      await db.$client.end();
      await sql.end();
      restoreEnvironment();
    }
  },
  15_000
);
