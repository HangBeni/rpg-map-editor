import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useMemo } from 'react';

import { getMapTokenInstancesCollection } from '@/collections/token-instances';
import { getMapTokenTemplateReferencesCollection } from '@/collections/token-template-references';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import {
  getReadableTokenVisibilities,
  materializePlacedToken,
} from '@/utils/token-instance';
import { tokenTemplateListInfiniteQueryConfig } from '@/utils/trpc';

interface UseMapEditorDataOptions {
  map: MapWithChunks | undefined;
  newMap: boolean;
  loadTokenLibrary: boolean;
}

export function useMapEditorData({
  map,
  newMap,
  loadTokenLibrary,
}: UseMapEditorDataOptions) {
  const { auth, trpc, trpcClient, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const mapId = newMap ? undefined : map?.id;
  const accessRole = map?.accessRole;
  const userId = auth?.user.id;
  const canBrowseTokenLibrary =
    !!userId &&
    (newMap || !!map) &&
    accessRole !== 'player' &&
    (map?.kind !== 'play' || accessRole === 'owner' || accessRole === 'gm');
  const libraryOptions = trpc.tokenTemplate.list.infiniteQueryOptions(
    {
      limit: 30,
      sorting: [
        { id: 'name', desc: false },
        { id: 'id', desc: false },
      ],
    },
    {
      ...tokenTemplateListInfiniteQueryConfig,
      enabled: canBrowseTokenLibrary && loadTokenLibrary,
      placeholderData: undefined,
      staleTime: 60_000,
    }
  );
  const [libraryPath, libraryInput] = libraryOptions.queryKey;
  // Keep the tRPC invalidation prefix and isolate cached pages by account.
  const libraryScope = { ...libraryInput, userId };
  const libraryQuery = useInfiniteQuery({
    ...libraryOptions,
    queryKey: [libraryPath, libraryScope],
  });
  const libraryTemplates = useMemo(() => {
    const templates = new Map<string, TokenTemplateWithAsset>();
    if (canBrowseTokenLibrary) {
      for (const page of libraryQuery.data?.pages ?? []) {
        for (const template of page.data) templates.set(template.id, template);
      }
    }
    return Array.from(templates.values());
  }, [canBrowseTokenLibrary, libraryQuery.data]);

  const tokenInstancesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getMapTokenInstancesCollection({
      mapId,
      trpcClient,
      queryClient,
      userId,
    });
  }, [mapId, trpcClient, queryClient, userId]);

  const tokenTemplateReferencesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getMapTokenTemplateReferencesCollection({
      mapId,
      trpcClient,
      queryClient,
      userId,
    });
  }, [mapId, trpcClient, queryClient, userId]);

  const liveTokenInstances = useLiveQuery(
    (query) => {
      if (!tokenInstancesCollection || !accessRole || !mapId) return null;

      return query
        .from({ token: tokenInstancesCollection })
        .where(({ token }) =>
          and(
            eq(token.mapId, mapId),
            inArray(token.visibility, [
              ...getReadableTokenVisibilities(accessRole),
            ])
          )
        );
    },
    [accessRole, mapId, tokenInstancesCollection]
  );
  const tokenTemplateReferences = useLiveQuery(
    () => tokenTemplateReferencesCollection,
    [tokenTemplateReferencesCollection]
  );

  const tokenTemplatesById = useMemo(() => {
    const templates = new Map(
      libraryTemplates.map((template) => [template.id, template] as const)
    );
    for (const template of tokenTemplateReferences.data ?? []) {
      templates.set(template.id, template);
    }

    return templates;
  }, [libraryTemplates, tokenTemplateReferences.data]);

  const tokens = useMemo(
    () =>
      (liveTokenInstances.data ?? [])
        .map((token) =>
          materializePlacedToken(
            token,
            tokenTemplatesById.get(token.templateId)
          )
        )
        .sort(
          (first, second) =>
            first.createdAt.getTime() - second.createdAt.getTime() ||
            first.id.localeCompare(second.id)
        ),
    [liveTokenInstances.data, tokenTemplatesById]
  );

  return {
    isTokenDataError:
      liveTokenInstances.isError || tokenTemplateReferences.isError,
    isTokenDataLoading:
      liveTokenInstances.isLoading || tokenTemplateReferences.isLoading,
    tokenInstancesCollection,
    tokenLibrary: {
      templates: libraryTemplates,
      isLoading: libraryQuery.isLoading,
      isError: libraryQuery.isError,
      isFetching: libraryQuery.isFetching,
      hasNextPage: libraryQuery.hasNextPage,
      onLoadMore: () => {
        void libraryQuery.fetchNextPage({ cancelRefetch: false });
      },
      onRetry: () => {
        if (libraryQuery.isFetchNextPageError) {
          void libraryQuery.fetchNextPage({ cancelRefetch: false });
        } else {
          void libraryQuery.refetch({ cancelRefetch: false });
        }
      },
    },
    tokenTemplatesById,
    tokens,
  };
}
