import { DbClient } from '@tanstack/react-db';
import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, localLink, type TRPCClient } from '@trpc/client';
import { initTRPC } from '@trpc/server';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { expect, mock, spyOn, test } from 'bun:test';
import superjson from 'superjson';
import { z } from 'zod';

import { getMapNotesCollection } from '@/collections/notes';
import { mapPresenceKey } from '@/collections/query-keys';
import { noteSchema } from '@/db/schemas/note/validation';
import type { AppRouter } from '@/trpc/routers';
import {
  MAX_KEYED_REFRESH_IDS,
  RefetchChannel,
} from '@/utils/refetch-channels';

mock.module('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings.join(''),
}));
const { refreshCollections } = await import('@/collections/sync');

test('notes reconcile optimistic mutations, failures and refreshed rows', async () => {
  const now = new Date();
  let rejectUpdates = false;
  let rejectKeyedReads = false;
  const requests: Array<{ mapId: string; ids?: string[] }> = [];
  let serverRows = [
    {
      id: 'note-1',
      mapId: 'map-1',
      ownerId: 'user-1',
      visibility: 'players' as const,
      visibilityRules: { userIds: [] as string[] },
      content: { text: 'before' },
      posX: 0,
      posY: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];
  const trpc = initTRPC.create({ transformer: superjson });
  const router = trpc.router({
    note: trpc.router({
      listForMap: trpc.procedure
        .input(
          z.object({ mapId: z.string(), ids: z.array(z.string()).optional() })
        )
        .query(({ input }) => {
          requests.push(input);
          if (rejectKeyedReads && input.ids)
            throw new Error('Keyed read failed');
          return serverRows.filter(
            (row) =>
              row.mapId === input.mapId &&
              (!input.ids || input.ids.includes(row.id))
          );
        }),
      update: trpc.procedure
        .input(
          z.object({
            id: z.string(),
            data: z.object({ content: noteSchema.shape.content.optional() }),
          })
        )
        .mutation(({ input }) => {
          if (rejectUpdates) throw new Error('Update denied');
          serverRows = serverRows.map((row) =>
            row.id === input.id && input.data.content
              ? {
                  ...row,
                  content: rejectKeyedReads
                    ? { text: `${input.data.content.text} (server)` }
                    : input.data.content,
                }
              : row
          );
        }),
    }),
    token: trpc.router({
      listForMap: trpc.procedure
        .input(z.object({ mapId: z.string() }))
        .query(() => []),
    }),
  });
  const trpcClient = createTRPCClient({
    links: [
      localLink({
        router,
        transformer: superjson,
        createContext: async () => ({}),
      }),
    ],
  }) as unknown as TRPCClient<AppRouter>;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const dbClient = new DbClient();
  const proxy = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const collection = getMapNotesCollection({
    mapId: 'map-1',
    userId: 'user-1',
    trpcClient,
    queryClient,
    dbClient,
  });

  try {
    await collection.preload();
    expect(collection.get('note-1')?.content.text).toBe('before');

    const transaction = collection.update('note-1', (draft) => {
      draft.content.text = 'edited';
    });
    await transaction.when('settled');
    expect(serverRows[0]?.content.text).toBe('edited');
    expect(collection.get('note-1')?.content.text).toBe('edited');

    rejectKeyedReads = true;
    const fallback = collection.update('note-1', (draft) => {
      draft.content.text = 'saved with snapshot';
    });
    await Promise.race([
      fallback.when('settled'),
      Bun.sleep(1_000).then(() => {
        throw new Error('Snapshot confirmation did not settle');
      }),
    ]);
    expect(serverRows[0]?.content.text).toBe('saved with snapshot (server)');
    expect(collection.get('note-1')?.content.text).toBe(
      'saved with snapshot (server)'
    );
    expect(requests.slice(-2)).toEqual([
      { mapId: 'map-1', ids: ['note-1'] },
      { mapId: 'map-1' },
    ]);
    rejectKeyedReads = false;

    rejectUpdates = true;
    const rejected = collection.update('note-1', (draft) => {
      draft.content.text = 'not saved';
    });
    // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
    await expect(rejected.when('settled')).rejects.toThrow('Update denied');
    expect(collection.get('note-1')?.content.text).toBe(
      'saved with snapshot (server)'
    );

    serverRows = [];
    await refreshCollections({
      event: {
        channel: RefetchChannel.mapNotes('map-1'),
        key: 'note-1',
        presence: ['user-1'],
      },
      currentMapId: 'map-1',
      userId: 'user-1',
      trpc: proxy,
      trpcClient,
      queryClient,
      dbClient,
    });
    expect(collection.has('note-1')).toBe(false);
    expect(queryClient.getQueryData(mapPresenceKey('user-1', 'map-1'))).toEqual(
      ['user-1']
    );

    const invalidate = spyOn(queryClient, 'invalidateQueries');
    await refreshCollections({
      event: { channel: null },
      currentMapId: 'map-1',
      userId: 'user-1',
      trpc: proxy,
      trpcClient,
      queryClient,
      dbClient,
    });
    const sharedWithKey = JSON.stringify(proxy.map.sharedWith.pathKey());
    expect(
      invalidate.mock.calls.filter(
        ([filters]) => JSON.stringify(filters?.queryKey) === sharedWithKey
      )
    ).toHaveLength(1);
    invalidate.mockRestore();

    serverRows = [
      {
        id: 'note-after-burst',
        mapId: 'map-1',
        ownerId: 'user-1',
        visibility: 'players',
        visibilityRules: { userIds: [] },
        content: { text: 'snapshot after burst' },
        posX: 0,
        posY: 0,
        createdAt: now,
        updatedAt: now,
      },
    ];
    const beforeBurst = requests.length;
    await Promise.all(
      Array.from({ length: MAX_KEYED_REFRESH_IDS + 1 }, (_, index) =>
        collection.refresh(`key-${index}`)
      )
    );
    expect(requests.slice(beforeBurst)).toEqual([{ mapId: 'map-1' }]);
    expect(collection.get('note-after-burst')?.content.text).toBe(
      'snapshot after burst'
    );
  } finally {
    await dbClient.cleanup();
    queryClient.clear();
  }
});
