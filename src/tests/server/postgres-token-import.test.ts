import { expect, mock, test } from 'bun:test';
import { ulid } from 'ulidx';

import {
  assertRealtimeTestConnections,
  connectRealtimeTestDb,
} from '@/tests/utils/realtime-test-db';

const testUrl = process.env.REALTIME_TEST_DATABASE_URL;

test.skipIf(!testUrl)(
  'import portraits survive retries and map copies without dangling references',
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
      removeObject: async () => {},
    }));
    const { i18n } = await import('@lingui/core');
    i18n.loadAndActivate({ locale: 'en', messages: {} });
    const { db } = await import('@/db');
    const { tokenTemplateRouter } =
      await import('@/trpc/routers/token-template');
    const { copyMapContent } = await import('@/db/session-duplicate');
    const { isAssetReferenced } = await import('@/server/asset-lifecycle');
    const id = `import-${ulid()}`;
    const imageId = `image-${id}`;
    const replacementId = `replacement-${id}`;
    const copyImageId = `copy-image-${id}`;
    const missingImageId = `missing-${id}`;
    const copyId = `copy-${id}`;
    const caller = (userId: string) =>
      tokenTemplateRouter.createCaller({
        auth: {
          user: { id: userId, isAnonymous: false },
          session: { expiresAt: new Date(Date.now() + 60_000) },
        },
        i18n: { t: (message: string) => message },
      } as never);
    const owner = caller(id);
    const assertCode = async (operation: Promise<unknown>, code: string) => {
      const error = await operation.then(
        () => null,
        (error: unknown) => error
      );
      expect(error).toMatchObject({ code });
    };
    try {
      await sql.query(
        'INSERT INTO "user" (id, name, email) VALUES ($1, $1, $2)',
        [id, `${id}@example.test`]
      );
      for (const assetId of [imageId, replacementId, copyImageId]) {
        await sql.query(
          "INSERT INTO asset (id, created_by, type, url) VALUES ($1, $2, 'image', $3)",
          [assetId, id, `https://example.test/${assetId}.png`]
        );
      }
      const input = {
        requestId: ulid(),
        json: JSON.stringify([
          {
            name: 'Guide',
            type: 'npc',
            system: {},
            items: [{ name: 'Lamp', type: 'equipment', system: {} }],
          },
          { name: 'Guard', type: 'npc', system: {} },
        ]),
        iconAssetIds: [imageId, ''],
        inventoryIconAssetIds: [[imageId], []],
      };
      const loadImported = async () =>
        (
          await sql.query<{
            id: string;
            icon_asset_id: string | null;
            public: boolean;
            metadata: { inventory: { iconAssetId: string | null }[] };
          }>(
            'SELECT id, icon_asset_id, public, metadata FROM token_template WHERE created_by = $1 ORDER BY id',
            [id]
          )
        ).rows;

      const imported = await Promise.all([
        owner.importJson(input),
        owner.importJson(input),
      ]);
      expect(imported).toEqual([{ count: 2 }, { count: 2 }]);
      const saved = await loadImported();
      expect(saved).toHaveLength(2);
      expect(saved[0]).toMatchObject({
        icon_asset_id: imageId,
        public: false,
        metadata: { inventory: [{ iconAssetId: imageId }] },
      });
      await assertCode(
        owner.importJson({ ...input, iconAssetIds: [replacementId, ''] }),
        'CONFLICT'
      );
      await assertCode(
        owner.importJson({
          ...input,
          inventoryIconAssetIds: [[replacementId], []],
        }),
        'CONFLICT'
      );
      await assertCode(
        owner.importJson({ ...input, inventoryIconAssetIds: undefined }),
        'CONFLICT'
      );
      expect(await loadImported()).toEqual(saved);
      await assertCode(
        owner.importJson({ ...input, inventoryIconAssetIds: [[], []] }),
        'BAD_REQUEST'
      );
      await assertCode(
        owner.importJson({
          ...input,
          inventoryIconAssetIds: [[missingImageId], []],
        }),
        'NOT_FOUND'
      );
      await assertCode(caller(`other-${id}`).importJson(input), 'NOT_FOUND');

      // A conflict must also roll back any missing rows reinserted by that attempt.
      await sql.query('DELETE FROM token_template WHERE id = $1', [
        saved[1]!.id,
      ]);
      await assertCode(
        owner.importJson({ ...input, iconAssetIds: [replacementId, ''] }),
        'CONFLICT'
      );
      expect(await loadImported()).toHaveLength(1);
      expect(await owner.importJson(input)).toEqual({ count: 2 });
      expect(await loadImported()).toHaveLength(2);

      await sql.query(
        "INSERT INTO map (id, owner_id, name, width, height, chunk_size) VALUES ($1, $1, 'Source', 16, 16, 16), ($2, $1, 'Copy', 16, 16, 16)",
        [id, copyId]
      );
      await sql.query(
        'INSERT INTO token_instance (id, map_id, template_id, owner_id, metadata) VALUES ($1, $1, $2, $1, $3)',
        [
          id,
          saved[0]!.id,
          {
            inventory: [
              { id: 'lamp', name: 'Lamp', iconAssetId: copyImageId },
              { id: 'lamp-2', name: 'Spare lamp', iconAssetId: copyImageId },
            ],
          },
        ]
      );
      await db.transaction(async (tx) => {
        await copyMapContent(tx, id, copyId);
        // The source is no longer a reference and the copy is not yet committed.
        await sql.query(
          "UPDATE token_instance SET metadata = '{}'::jsonb WHERE id = $1",
          [id]
        );
        await assertCode(
          sql.query('SELECT id FROM asset WHERE id = $1 FOR UPDATE NOWAIT', [
            copyImageId,
          ]),
          '55P03'
        );
      });
      const copied = await sql.query<{
        metadata: { inventory: { iconAssetId: string }[] };
      }>('SELECT metadata FROM token_instance WHERE map_id = $1', [copyId]);
      expect(
        copied.rows[0]?.metadata.inventory.map((item) => item.iconAssetId)
      ).toEqual([copyImageId, copyImageId]);
      expect(
        await db.transaction((tx) => isAssetReferenced(tx, copyImageId))
      ).toBe(true);

      // An already-missing portrait aborts the whole copy instead of persisting its ID.
      await sql.query('UPDATE token_instance SET metadata = $2 WHERE id = $1', [
        id,
        { inventory: [{ id: 'missing', iconAssetId: missingImageId }] },
      ]);
      await assertCode(
        db.transaction((tx) => copyMapContent(tx, id, copyId)),
        'NOT_FOUND'
      );
      const count = await sql.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM token_instance WHERE map_id = $1',
        [copyId]
      );
      expect(count.rows[0]?.count).toBe(1);
    } finally {
      await sql.query('DELETE FROM map WHERE owner_id = $1', [id]);
      await sql.query('DELETE FROM token_template WHERE created_by = $1', [id]);
      await sql.query('DELETE FROM asset WHERE created_by = $1', [id]);
      await sql.query('DELETE FROM "user" WHERE id = $1', [id]);
      await db.$client.end();
      await sql.end();
      restoreEnvironment();
    }
  },
  15_000
);
