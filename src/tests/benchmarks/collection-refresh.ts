import { DbClient } from '@tanstack/react-db';
import { QueryClient } from '@tanstack/react-query';
import { createTRPCClient, localLink, type TRPCClient } from '@trpc/client';
import { initTRPC } from '@trpc/server';
import superjson from 'superjson';
import { z } from 'zod';

import { getMapNotesCollection } from '@/collections/notes';
import type { AppRouter } from '@/trpc/routers';

// In-process measurement: excludes PostgreSQL, WebSockets and browser rendering.
const now = new Date();
const rows = Array.from({ length: 500 }, (_, index) => ({
  id: `note-${index}`,
  mapId: 'map-1',
  ownerId: 'user-1',
  visibility: 'players' as const,
  visibilityRules: { userIds: [] },
  content: { text: 'note' },
  posX: index,
  posY: 0,
  createdAt: now,
  updatedAt: now,
}));
const trpc = initTRPC.create({ transformer: superjson });
const router = trpc.router({
  note: trpc.router({
    listForMap: trpc.procedure
      .input(
        z.object({ mapId: z.string(), ids: z.array(z.string()).optional() })
      )
      .query(({ input }) =>
        rows.filter(
          (row) =>
            row.mapId === input.mapId &&
            (!input.ids || input.ids.includes(row.id))
        )
      ),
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
const queryClient = new QueryClient();
const dbClient = new DbClient();
const notes = getMapNotesCollection({
  mapId: 'map-1',
  userId: 'user-1',
  queryClient,
  dbClient,
  trpcClient,
});

try {
  await notes.preload();
  for (const mode of ['keyed', 'full'] as const) {
    const start = performance.now();
    for (let index = 0; index < 30; index++) {
      rows[0]!.content = { text: `change-${mode}-${index}` };
      await notes.refresh(mode === 'keyed' ? 'note-0' : undefined);
    }
    console.log(
      `${mode}: ${((performance.now() - start) / 30).toFixed(2)} ms/refresh (500 notes)`
    );
  }
} finally {
  await dbClient.cleanup();
  queryClient.clear();
}
