import { DbClient } from '@tanstack/react-db';
import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, localLink, type TRPCClient } from '@trpc/client';
import { initTRPC, TRPCError } from '@trpc/server';
import { expect, mock, test } from 'bun:test';
import superjson from 'superjson';
import { z } from 'zod';

import type { AppRouter } from '@/trpc/routers';

mock.module('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings.join(''),
}));
const { getMapTokenInstancesCollection } =
  await import('@/collections/token-instances');
const { tokenInstanceMapListSchema, tokenMoveManySchema } =
  await import('@/db/schemas/token-instance/validation');

test('token moves confirm server versions and stale moves roll back', async () => {
  const now = new Date();
  let row = {
    id: 'token-1',
    mapId: 'map-1',
    templateId: 'template-1',
    nameOverride: null,
    posX: 0,
    posY: 0,
    rotation: 0,
    visibility: 'public' as const,
    ownerId: null,
    modifiedBy: null,
    version: 1,
    metadata: {},
    createdAt: now,
    updatedAt: now,
  };
  const trpc = initTRPC.create({ transformer: superjson });
  const router = trpc.router({
    token: trpc.router({
      listForMap: trpc.procedure
        .input(
          tokenInstanceMapListSchema.extend({
            ids: z.array(z.string()).optional(),
          })
        )
        .query(({ input }) =>
          input.mapId === row.mapId &&
          (!input.ids || input.ids.includes(row.id))
            ? [row]
            : []
        ),
      moveMany: trpc.procedure
        .input(tokenMoveManySchema)
        .mutation(({ input }) => {
          const token = input.tokens[0];
          if (!token || token.expectedVersion !== row.version)
            throw new TRPCError({ code: 'CONFLICT' });
          row = {
            ...row,
            posX: token.posX,
            posY: token.posY,
            version: row.version + 1,
          };
        }),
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
  const collection = getMapTokenInstancesCollection({
    mapId: 'map-1',
    userId: 'user-1',
    dbClient,
    queryClient,
    trpcClient,
  });
  try {
    await collection.preload();
    const move = collection.update('token-1', (draft) => {
      draft.posX = 2;
    });
    await move.when('settled');
    expect(collection.get('token-1')?.version).toBe(2);
    expect(collection.get('token-1')?.posX).toBe(2);

    row = { ...row, version: 3, posX: 4 };
    const staleMove = collection.update('token-1', (draft) => {
      draft.posX = 5;
    });
    // oxlint-disable-next-line typescript/await-thenable -- bun's matcher is a thenable, not a Promise.
    await expect(staleMove.when('settled')).rejects.toThrow();
    expect(collection.get('token-1')?.posX).toBe(2);
    await collection.refresh('token-1');
    expect(collection.get('token-1')?.posX).toBe(4);
    expect(collection.get('token-1')?.version).toBe(3);
  } finally {
    await dbClient.cleanup();
    queryClient.clear();
  }
});
