import { expect, test } from 'bun:test';
import { Client } from 'pg';

import { assertRealtimeTestConnections } from '@/tests/utils/realtime-test-db';
import { RefetchChannel } from '@/utils/refetch-channels';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'persisted changes reach the listener on their feature channels',
  async () => {
    if (!testUrl) throw new Error('REALTIME_TEST_DATABASE_URL is required');
    const sql = new Client({ connectionString: testUrl });
    await sql.connect();
    const previousUrl = process.env.DATABASE_URL;
    const previousDirectUrl = process.env.DATABASE_URL_UNPOOLED;
    const id = `channels-${crypto.randomUUID()}`;
    let createdUser = false;
    try {
      const database = await sql.query<{ name: string }>(
        'SELECT current_database() AS name'
      );
      if (!database.rows[0]?.name.endsWith('_test'))
        throw new Error('The realtime test database name must end with _test');

      process.env.DATABASE_URL = testUrl;
      process.env.DATABASE_URL_UNPOOLED = testUrl;
      const { dbEnv } = await import('@/utils/db-env');
      assertRealtimeTestConnections(testUrl, dbEnv);
      const { collectionChanges } = await import('@/server/collection-sync');
      const {
        startCollectionSync,
        stopCollectionSync,
        waitForCollectionSyncReady,
      } = await import('@/server/collection-sync-listener');

      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2)',
        [id, `${id}@example.test`]
      );
      createdUser = true;
      await sql.query(
        "INSERT INTO game_session (id, owner_id, name, expires_at) VALUES ($1, $1, 'Session', now() + interval '1 day')",
        [id]
      );
      await sql.query(
        "INSERT INTO map (id, owner_id, name, width, height, chunk_size, kind, session_id) VALUES ($1, $1, 'Map', 16, 16, 16, 'play', $1)",
        [id]
      );
      await sql.query(
        "INSERT INTO token_template (id, name, created_by) VALUES ($1, 'Token', $1)",
        [id]
      );
      await sql.query(
        "INSERT INTO tile_definition (id, name, category, color, created_by) VALUES ($1, 'Tile', 'other', '#000000', $1)",
        [id]
      );

      startCollectionSync();
      const events = collectionChanges();
      const iterator = events[Symbol.asyncIterator]();
      const check = async (
        statement: string,
        expected: string[],
        forbidden: string[] = []
      ) => {
        await sql.query('BEGIN');
        try {
          await sql.query(statement, [id]);
          await sql.query('SELECT public.notify_collection_change($1, $2)', [
            RefetchChannel.mapList,
            'sentinel',
          ]);
          await sql.query('COMMIT');
        } catch (error) {
          await sql.query('ROLLBACK');
          throw error;
        }
        const received: Array<{ channel: string; key?: string }> = [];
        while (true) {
          const event = await Promise.race([
            iterator.next(),
            new Promise<never>((_, reject) => {
              AbortSignal.timeout(2_000).addEventListener(
                'abort',
                () => reject(new Error(`Timed out: ${statement}`)),
                { once: true }
              );
            }),
          ]);
          if (event.value?.key === 'sentinel') break;
          if (event.value) received.push(event.value);
        }
        const channels = received.map((event) => event.channel);
        expect(channels).toEqual(expect.arrayContaining(expected));
        for (const channel of forbidden)
          expect(channels).not.toContain(channel);
        return received;
      };
      try {
        expect(await waitForCollectionSyncReady()).toBe(true);
        await check(
          "INSERT INTO map_chunk (map_id, chunk_x, chunk_y, layer) VALUES ($1, 0, 0, 'ground')",
          [RefetchChannel.mapChunks(id)]
        );
        await check('INSERT INTO map_build_plan (map_id) VALUES ($1)', [
          RefetchChannel.mapBuildPlan(id),
        ]);
        await check(
          "INSERT INTO map_fog_group (id, map_id, name) VALUES ($1, $1, 'Fog')",
          [RefetchChannel.mapDetails(id), RefetchChannel.mapTokens(id)]
        );
        await check(
          'INSERT INTO note (id, map_id, owner_id) VALUES ($1, $1, $1)',
          [RefetchChannel.mapNotes(id)]
        );
        await check(
          'INSERT INTO token_instance (id, map_id, template_id, owner_id) VALUES ($1, $1, $1, $1)',
          [RefetchChannel.mapTokens(id), RefetchChannel.mapTokenReferences(id)]
        );
        await check(
          "INSERT INTO gm_helper_note (id, map_id, created_by, name, kind, text_body, pos_x, pos_y) VALUES ($1, $1, $1, 'Helper', 'text', 'Text', 0, 0)",
          [RefetchChannel.mapGmHelpers(id)]
        );
        await check(
          "INSERT INTO gm_session_cue (id, session_id, map_id, slot, kind, text_body) VALUES ($1, $1, $1, 'visual', 'text', 'Text')",
          [
            RefetchChannel.mapGmPresentation(id),
            RefetchChannel.sessionDiscovery,
          ]
        );
        await check(
          'INSERT INTO tile_share (tile_id, user_id) VALUES ($1, $1)',
          [RefetchChannel.tileLibrary]
        );
        const templateEvents = await check(
          "UPDATE token_template SET name = 'Updated' WHERE id = $1",
          [RefetchChannel.tokenTemplateList]
        );
        expect(templateEvents).toContainEqual({
          channel: RefetchChannel.tokenTemplateList,
          key: undefined,
        });
        await check(
          "INSERT INTO map_member (map_id, user_id, role) VALUES ($1, $1, 'player')",
          [RefetchChannel.mapSharedWith, RefetchChannel.mapDetails(id)]
        );
        await check(
          "INSERT INTO session_member (session_id, user_id, role) VALUES ($1, $1, 'player')",
          [RefetchChannel.sessionDiscovery, RefetchChannel.mapNotes(id)]
        );
        await check(
          "UPDATE game_session SET last_activity_at = last_activity_at + interval '1 second' WHERE id = $1",
          [RefetchChannel.sessionDiscovery],
          [RefetchChannel.mapNotes(id), RefetchChannel.mapTokens(id)]
        );
      } finally {
        await events.close();
        await stopCollectionSync();
      }
    } finally {
      if (createdUser)
        await sql.query('DELETE FROM "user" WHERE id = $1', [id]);
      await sql.end();
      if (previousUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousUrl;
      if (previousDirectUrl === undefined)
        delete process.env.DATABASE_URL_UNPOOLED;
      else process.env.DATABASE_URL_UNPOOLED = previousDirectUrl;
    }
  },
  30_000
);
