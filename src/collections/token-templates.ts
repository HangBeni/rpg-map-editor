import { queryCollectionOptions } from '@tanstack/query-db-collection';
import { createCollection } from '@tanstack/react-db';
import type { QueryClient, QueryFunctionContext } from '@tanstack/react-query';

import { tokenTemplateWithAssetSchema } from '@/db/schemas/token-template/validation';
import type { TRPCProxy } from '@/router';

interface TokenTemplatesCollectionOptions {
  queryClient: QueryClient;
  trpc: TRPCProxy;
}

export function createTokenTemplatesCollection({
  queryClient,
  trpc,
}: TokenTemplatesCollectionOptions) {
  const listQueryOptions = trpc.tokenTemplate.listForEditor.queryOptions();
  const listQueryFn = listQueryOptions.queryFn;

  return createCollection(
    queryCollectionOptions({
      id: 'editor-token-templates',
      queryKey: listQueryOptions.queryKey,
      queryFn: async (context: QueryFunctionContext) => {
        if (typeof listQueryFn !== 'function') return [];

        return listQueryFn({
          client: queryClient,
          meta: context.meta,
          queryKey: listQueryOptions.queryKey,
          signal: context.signal,
        });
      },
      queryClient,
      schema: tokenTemplateWithAssetSchema,
      getKey: (template) => template.id,
      compare: (first, second) =>
        first.metadata.type.localeCompare(second.metadata.type) ||
        first.name.localeCompare(second.name) ||
        first.id.localeCompare(second.id),
      staleTime: 0,
    })
  );
}

export type TokenTemplatesCollection = ReturnType<
  typeof createTokenTemplatesCollection
>;
