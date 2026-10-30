import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type { QueryClient } from '@tanstack/react-query';
import type { TRPCClient } from '@trpc/client';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { AppRouter } from '@/trpc/routers';

const collections = new Map<string, TokenTemplatesCollection>();

/**
 * TanStack DB collection of token templates available to the editor (the
 * user's own plus shared ones). Mirrors `tokenTemplate.listForEditor` and
 * refreshes on the global `tokenTemplateList` channel. No local mutation
 * handlers: template edits go through the template management UI. Scoped per
 * user because the visible set depends on ownership.
 */
export function createTokenTemplatesCollection({
  trpcClient,
  queryClient,
  userId,
}: {
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  userId: string;
}) {
  return createCollection(
    queryCollectionOptions({
      queryKey: ['collection', 'templates', userId],
      queryClient,
      queryFn: ({ signal }) =>
        trpcClient.tokenTemplate.listForEditor.query(undefined, { signal }),
      gcTime: 0,
      staleTime: Infinity,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      getKey: (row) => row.id,
      schema: tokenTemplateWithAssetSchema,
      compare: (first, second) =>
        first.metadata.type.localeCompare(second.metadata.type) ||
        first.name.localeCompare(second.name) ||
        first.id.localeCompare(second.id),
    })
  );
}

export type TokenTemplatesCollection = ReturnType<
  typeof createTokenTemplatesCollection
>;

/**
 * Get (or create) the shared token templates collection for a user.
 * Memoized so the route loader and editor hooks share one live collection.
 */
export function getTokenTemplatesCollection(options: {
  trpcClient: TRPCClient<AppRouter>;
  queryClient: QueryClient;
  userId: string;
}) {
  const existing = collections.get(options.userId);
  if (existing) return existing;
  const collection = createTokenTemplatesCollection(options);
  collections.set(options.userId, collection);
  return collection;
}

/**
 * Destroy all token templates collections except `userId`. Called on editor
 * route enter/leave so abandoned users release their query observers and rows.
 */
export async function cleanupTokenTemplatesCollectionsExcept(userId?: string) {
  for (const [key, collection] of collections) {
    if (key === userId) continue;
    collections.delete(key);
    await collection.cleanup({ dependents: true });
  }
}
