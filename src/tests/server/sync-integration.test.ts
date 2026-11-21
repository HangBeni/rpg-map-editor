import { DbClient } from '@tanstack/react-db';
import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, localLink, type TRPCClient } from '@trpc/client';
import { initTRPC } from '@trpc/server';
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query';
import { expect, mock, test } from 'bun:test';
import superjson from 'superjson';
import { z } from 'zod';

import { getMapNotesCollection } from '@/collections/notes';
import {
  mapPresenceKey,
  templateCollectionKey,
} from '@/collections/query-keys';
import { templateEditingScope } from '@/hooks/use-token-template-presence';
import {
  COLLECTION_RESET_CHANNEL,
  publishCollectionChange,
} from '@/server/collection-sync';
import { getTemplateLock, listTemplatePresence } from '@/server/presence';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

const roles = new Map<string, 'owner' | 'editor' | 'viewer'>();
let editingAccessGate:
  | {
      entered: ReturnType<typeof Promise.withResolvers<void>>;
      release: ReturnType<typeof Promise.withResolvers<void>>;
    }
  | undefined;
const trpc = initTRPC.context<{ auth: { user: { id: string } } }>().create({
  transformer: superjson,
});
mock.module('@/trpc/init', () => ({
  router: trpc.router,
  protectedProcedure: trpc.procedure,
}));
mock.module('@/db/access', () => ({
  getMapAccessRole: async (_mapId: string, userId: string) => roles.get(userId),
  getTokenTemplateAccessRole: async (_templateId: string, userId: string) =>
    roles.get(userId),
  getTokenTemplateAccess: async (_templateId: string, userId: string) => {
    const gate = editingAccessGate;
    if (gate) {
      editingAccessGate = undefined;
      gate.entered.resolve();
      await gate.release.promise;
    }
    const role = roles.get(userId);
    return role ? { role, version: 1 } : null;
  },
}));
mock.module('@/server/collection-sync-listener', () => ({
  waitForCollectionSyncReady: async () => true,
}));
mock.module('@lingui/core/macro', () => ({
  msg: (strings: TemplateStringsArray) => strings.join(''),
  t: (strings: TemplateStringsArray) => strings.join(''),
}));
const { syncRouter } = await import('@/trpc/routers/sync');
const { clearRevokedCollections, refreshCollections } =
  await import('@/collections/sync');

const client = (id: string) =>
  createTRPCClient<typeof syncRouter>({
    links: [
      localLink({
        router: syncRouter,
        transformer: superjson,
        createContext: async () => ({ auth: { user: { id } } }) as never,
      }),
    ],
  });

async function waitUntil(condition: () => boolean) {
  const deadline = Date.now() + 2_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for sync');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

test('revocation removes cached collection data even when collection cleanup fails', async () => {
  const queryClient = new QueryClient();
  const trpcClient = client('viewer') as unknown as TRPCClient<AppRouter>;
  const proxy = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const failure = new Error('Collection cleanup failed');
  const dbClient = {
    cleanup: async () => {
      throw failure;
    },
  } as unknown as DbClient;
  const presenceKey = mapPresenceKey('viewer', 'map');
  const templateKey = templateCollectionKey('viewer', 'map');
  queryClient.setQueryData(presenceKey, ['viewer']);
  queryClient.setQueryData(templateKey, ['private']);
  // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
  await expect(
    clearRevokedCollections({
      userId: 'viewer',
      mapId: 'map',
      trpc: proxy,
      queryClient,
      dbClient,
    })
  ).rejects.toThrow('Collection cleanup failed');
  expect(queryClient.getQueryData(presenceKey)).toBeUndefined();
  expect(queryClient.getQueryData(templateKey)).toBeUndefined();
  queryClient.clear();
});

test('template subscriptions deliver presence and release an editing lock', async () => {
  const templateId = 'integration-template';
  const clientId = crypto.randomUUID();
  roles.set('editor', 'editor');
  roles.set('viewer', 'viewer');
  const editor = client('editor');
  const viewer = client('viewer');
  const snapshots: Array<
    Array<{ userId: string; editing: boolean; fields: string[] }>
  > = [];
  const editorSub = editor.listen.subscribe(
    { templateId, clientId },
    { onData: () => {} }
  );
  const viewerSub = viewer.listen.subscribe(
    { templateId, clientId: crypto.randomUUID() },
    {
      onData: (event) => {
        if (event.templatePresence) snapshots.push(event.templatePresence);
      },
    }
  );
  try {
    await waitUntil(() => listTemplatePresence(templateId).length === 2);
    await editor.setTemplateEditing.mutate({
      templateId,
      clientId,
      editing: true,
      fields: ['name'],
    });
    await waitUntil(() =>
      snapshots.some((peers) =>
        peers.some((peer) => peer.userId === 'editor' && peer.editing)
      )
    );
    expect(getTemplateLock(templateId, 'viewer')).toBe('editor');
    expect(
      snapshots.at(-1)?.find((peer) => peer.userId === 'editor')?.fields
    ).toEqual(['name']);
    // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
    await expect(
      viewer.setTemplateEditing.mutate({
        templateId,
        editing: true,
        fields: [],
      })
    ).rejects.toThrow();
    editorSub.unsubscribe();
    await waitUntil(() => !getTemplateLock(templateId, 'viewer'));
    expect(listTemplatePresence(templateId).map((peer) => peer.userId)).toEqual(
      ['viewer']
    );
  } finally {
    editorSub.unsubscribe();
    viewerSub.unsubscribe();
    await waitUntil(() => listTemplatePresence(templateId).length === 0);
    roles.clear();
  }
});

test('editing reports from a tab retain their order when access checks are delayed', async () => {
  const templateId = 'ordered-editing-template';
  const clientId = crypto.randomUUID();
  roles.set('editor', 'editor');
  const app = trpc.router({ sync: syncRouter });
  const trpcClient = createTRPCClient({
    links: [
      localLink({
        router: app,
        transformer: superjson,
        createContext: async () =>
          ({ auth: { user: { id: 'editor' } } }) as never,
      }),
    ],
  });
  const queryClient = new QueryClient();
  const proxy = createTRPCOptionsProxy({ client: trpcClient, queryClient });
  const subscription = trpcClient.sync.listen.subscribe(
    { templateId, clientId },
    { onData: () => {} }
  );
  const gate = {
    entered: Promise.withResolvers<void>(),
    release: Promise.withResolvers<void>(),
  };
  try {
    await waitUntil(() => listTemplatePresence(templateId).length === 1);
    const options = proxy.sync.setTemplateEditing.mutationOptions({
      scope: templateEditingScope,
    });
    editingAccessGate = gate;
    const first = queryClient.getMutationCache().build(queryClient, options);
    const firstDone = first.execute({
      templateId,
      clientId,
      editing: false,
      fields: [],
    });
    await gate.entered.promise;
    const second = queryClient.getMutationCache().build(queryClient, options);
    const secondDone = second.execute({
      templateId,
      clientId,
      editing: true,
      fields: ['name'],
    });
    await waitUntil(() => second.state.status === 'pending');
    expect(second.state.isPaused).toBe(true);
    gate.release.resolve();
    await Promise.all([firstDone, secondDone]);
    expect(getTemplateLock(templateId, 'other')).toBe('editor');
  } finally {
    gate.release.resolve();
    editingAccessGate = undefined;
    subscription.unsubscribe();
    await waitUntil(() => listTemplatePresence(templateId).length === 0);
    queryClient.clear();
    roles.clear();
  }
});

test('map subscriptions filter GM events and terminate when access is revoked', async () => {
  const mapId = 'integration-map';
  const channels: Array<string | null> = [];
  let forbidden = false;
  roles.set('viewer', 'viewer');
  const subscription = client('viewer').listen.subscribe(
    { mapId, clientId: crypto.randomUUID() },
    {
      onData: (event) => channels.push(event.channel),
      onError: (error) => {
        forbidden = error.data?.code === 'FORBIDDEN';
      },
    }
  );
  try {
    await waitUntil(() => channels.includes(null));
    publishCollectionChange(RefetchChannel.mapGmHelpers(mapId));
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'token-1');
    await waitUntil(() => channels.includes(RefetchChannel.mapTokens(mapId)));
    expect(channels).not.toContain(RefetchChannel.mapGmHelpers(mapId));
    roles.delete('viewer');
    publishCollectionChange(RefetchChannel.mapTokens(mapId));
    await waitUntil(() => forbidden);
  } finally {
    subscription.unsubscribe();
    roles.clear();
  }
});

test('map subscriptions route authorized channels and reset after listener recovery', async () => {
  const mapId = 'routing-map';
  const events: Array<{ channel: string | null; key?: string }> = [];
  roles.set('owner', 'owner');
  const subscription = client('owner').listen.subscribe(
    { mapId, clientId: crypto.randomUUID() },
    { onData: (event) => events.push(event) }
  );
  try {
    await waitUntil(() => events.some((event) => event.channel === null));
    publishCollectionChange(RefetchChannel.mapNotes('different-map'), 'hidden');
    publishCollectionChange(RefetchChannel.sessionDiscovery);
    publishCollectionChange(RefetchChannel.mapBuildPlan(mapId));
    publishCollectionChange(RefetchChannel.mapTokens(mapId), 'token-1');
    await waitUntil(() =>
      events.some((event) => event.channel === RefetchChannel.mapTokens(mapId))
    );
    expect(events).not.toContainEqual(
      expect.objectContaining({
        channel: RefetchChannel.mapNotes('different-map'),
      })
    );
    expect(events).not.toContainEqual(
      expect.objectContaining({ channel: RefetchChannel.sessionDiscovery })
    );
    expect(events).toContainEqual(
      expect.objectContaining({ channel: RefetchChannel.mapBuildPlan(mapId) })
    );
    expect(events).toContainEqual(
      expect.objectContaining({
        channel: RefetchChannel.mapTokens(mapId),
        key: 'token-1',
      })
    );
    publishCollectionChange(COLLECTION_RESET_CHANNEL);
    await waitUntil(
      () => events.filter((event) => event.channel === null).length === 2
    );
  } finally {
    subscription.unsubscribe();
    roles.clear();
  }
});

test('feature events invalidate the receiving query and update presence', async () => {
  const mapId = 'query-routing-map';
  const userId = 'query-routing-user';
  const sessionId = 'query-routing-session';
  const queryClient = new QueryClient();
  const dbClient = new DbClient();
  const trpcClient = client(userId) as unknown as TRPCClient<AppRouter>;
  const proxy = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  const cases: Array<[string, readonly unknown[]]> = [
    [RefetchChannel.mapList, proxy.map.list.pathKey()],
    [RefetchChannel.bomSearch, proxy.billOfMaterials.search.pathKey()],
    [RefetchChannel.mapSharedWith, proxy.map.sharedWith.pathKey()],
    [RefetchChannel.tokenTemplateList, templateCollectionKey(userId)],
    [RefetchChannel.tileLibrary, proxy.tileDefinition.list.pathKey()],
    [
      RefetchChannel.sessionDiscovery,
      proxy.gameSession.get.queryKey({ sessionId }),
    ],
    [RefetchChannel.mapDetails(mapId), proxy.map.getMapById.pathKey()],
    [RefetchChannel.mapChunks(mapId), proxy.map.getChunks.pathKey()],
    [
      RefetchChannel.mapBuildPlan(mapId),
      proxy.billOfMaterials.get.queryKey({ mapId }),
    ],
    [
      RefetchChannel.mapTokenReferences(mapId),
      templateCollectionKey(userId, mapId),
    ],
    [
      RefetchChannel.mapGmHelpers(mapId),
      proxy.gmHelperNote.listForMap.queryKey({ mapId }),
    ],
    [
      RefetchChannel.mapGmPresentation(mapId),
      proxy.gmSessionCue.getState.queryKey({ sessionId }),
    ],
  ];
  for (const [channel, key] of cases) {
    queryClient.clear();
    queryClient.setQueryData(key, 'cached');
    queryClient.setQueryData(['unrelated'], 'unchanged');
    await refreshCollections({
      event: { channel, presence: ['peer'] },
      currentMapId: mapId,
      sessionId,
      userId,
      trpc: proxy,
      trpcClient,
      queryClient,
      dbClient,
    });
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(['unrelated'])?.isInvalidated).toBe(false);
    expect(queryClient.getQueryData(mapPresenceKey(userId, mapId))).toEqual([
      'peer',
    ]);
  }
  queryClient.clear();
});

test('a subscription notification refreshes the receiving note collection', async () => {
  const now = new Date();
  let text = 'before';
  const noteRouter = trpc.router({
    note: trpc.router({
      listForMap: trpc.procedure
        .input(
          z.object({ mapId: z.string(), ids: z.array(z.string()).optional() })
        )
        .query(({ input }) =>
          input.mapId === 'integration-map' &&
          (!input.ids || input.ids.includes('note-1'))
            ? [
                {
                  id: 'note-1',
                  mapId: input.mapId,
                  ownerId: 'editor',
                  visibility: 'players' as const,
                  visibilityRules: { userIds: [] },
                  content: { text },
                  posX: 0,
                  posY: 0,
                  createdAt: now,
                  updatedAt: now,
                },
              ]
            : []
        ),
    }),
  });
  const trpcClient = createTRPCClient({
    links: [
      localLink({
        router: noteRouter,
        transformer: superjson,
        createContext: async () => ({ auth: { user: { id: 'editor' } } }),
      }),
    ],
  }) as unknown as TRPCClient<AppRouter>;
  const queryClient = new QueryClient();
  const dbClient = new DbClient();
  const collection = getMapNotesCollection({
    mapId: 'integration-map',
    userId: 'editor',
    dbClient,
    queryClient,
    trpcClient,
  });
  const proxy = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  roles.set('editor', 'editor');
  let ready = false;
  const updated = Promise.withResolvers<void>();
  const subscription = client('editor').listen.subscribe(
    { mapId: 'integration-map', clientId: crypto.randomUUID() },
    {
      onData: (event) => {
        if (event.channel === null) ready = true;
        if (event.channel === RefetchChannel.mapNotes('integration-map')) {
          void refreshCollections({
            event,
            currentMapId: 'integration-map',
            userId: 'editor',
            trpc: proxy,
            trpcClient,
            queryClient,
            dbClient,
          }).then(updated.resolve, updated.reject);
        }
      },
      onError: updated.reject,
    }
  );
  try {
    await collection.preload();
    await waitUntil(() => ready);
    expect(collection.get('note-1')?.content.text).toBe('before');
    text = 'after';
    publishCollectionChange(
      RefetchChannel.mapNotes('integration-map'),
      'note-1'
    );
    await updated.promise;
    expect(collection.get('note-1')?.content.text).toBe('after');
  } finally {
    subscription.unsubscribe();
    await dbClient.cleanup();
    queryClient.clear();
    roles.clear();
  }
});
