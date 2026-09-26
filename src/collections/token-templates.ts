import { createCollection } from '@tanstack/react-db';
import type { TRPCClient } from '@trpc/client';
import { scopedTrpcCollectionOptions } from 'trpc-db-collection';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { AppRouter } from '@/trpc/routers';
import { RefetchChannel } from '@/utils/refetch-channels';

import { subscribeCollection } from './utils/subscribe';

const collections = new Map<string, TokenTemplatesCollection>();

/**
 * Create the TanStack DB collection of token templates available to the
 * editor (the user's own plus shared ones).
 *
 * The collection mirrors `tokenTemplate.listForEditor` and refreshes on the
 * global `tokenTemplateList` channel. It has no local mutation handlers:
 * template edits go through the template management UI, not the map editor.
 * Scoped per user because the visible template set depends on ownership.
 *
 * @returns A TanStack DB collection of token template rows, ordered by type,
 *        name, and id.
 */
export function createTokenTemplatesCollection({
  trpcClient,
  userId,
}: {
  trpcClient: TRPCClient<AppRouter>;
  userId: string;
}) {
  return createCollection({
    ...scopedTrpcCollectionOptions({
      id: `editor-token-templates:${userId}`,
      getKey: (template) => template.id,
      list: () => trpcClient.tokenTemplate.listForEditor.query(),
      listen: (refresh) =>
        subscribeCollection(
          trpcClient,
          undefined,
          RefetchChannel.tokenTemplateList,
          refresh
        ),
    }),
    schema: tokenTemplateWithAssetSchema,
    compare: (first, second) =>
      first.metadata.type.localeCompare(second.metadata.type) ||
      first.name.localeCompare(second.name) ||
      first.id.localeCompare(second.id),
  });
}

export type TokenTemplatesCollection = ReturnType<
  typeof createTokenTemplatesCollection
>;

/**
 * Get (or create) the shared token templates collection for a user.
 *
 * Memoized per user so the route loader and editor hooks operate on the
 * same live collection and its single subscription.
 *
 * @param options The tRPC client and user id that scope the collection.
 * @returns The shared collection instance for that user.
 */
export function getTokenTemplatesCollection(options: {
  trpcClient: TRPCClient<AppRouter>;
  userId: string;
}) {
  const existing = collections.get(options.userId);
  if (existing) return existing;
  const collection = createTokenTemplatesCollection(options);
  collections.set(options.userId, collection);
  return collection;
}

/**
 * Destroy all token templates collections except the one for `userId`.
 *
 * Called when the editor route is entered or left so abandoned users stop
 * holding their SSE listeners and in-memory rows.
 *
 * @param userId The user whose collection should stay alive, or undefined
 *        to destroy all of them.
 */
export function cleanupTokenTemplatesCollectionsExcept(userId?: string) {
  for (const [key, collection] of collections) {
    if (key === userId) continue;
    collections.delete(key);
    void collection.cleanup();
  }
}
