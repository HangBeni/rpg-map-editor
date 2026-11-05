// @ts-nocheck
// RC version mismatch between @tanstack/db and @tanstack/query-db-collection
import { and, eq, inArray, useLiveQuery } from '@tanstack/react-db';
import { useRouteContext } from '@tanstack/react-router';
import { useMemo } from 'react';

import {
  getMapTokenInstancesCollection,
  type MapTokenInstancesCollection,
} from '@/collections/token-instances';
import { getTokenTemplatesCollection } from '@/collections/token-templates';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import {
  getReadableTokenVisibilities,
  materializePlacedToken,
} from '@/utils/token-instance';

interface UseMapEditorDataOptions {
  map: MapWithChunks | undefined;
  newMap: boolean;
}

export function useMapEditorData({ map, newMap }: UseMapEditorDataOptions): {
  isTokenDataError: boolean;
  isTokenDataLoading: boolean;
  tokenInstancesCollection: MapTokenInstancesCollection | null;
  tokenTemplates: TokenTemplateWithAsset[];
  tokenTemplatesById: ReadonlyMap<string, TokenTemplateWithAsset>;
  tokens: PlacedToken[];
} {
  const { auth, trpcClient, queryClient, dbClient } = useRouteContext({
    from: '/_protected',
  });
  const mapId = newMap ? undefined : map?.id;
  const accessRole = map?.accessRole;
  const userId = auth?.user.id;
  const needsTokenLibrary =
    map?.kind !== 'play' || accessRole === 'owner' || accessRole === 'gm';

  const tokenInstancesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getMapTokenInstancesCollection({
      mapId,
      trpcClient,
      queryClient,
      dbClient,
      userId,
    });
  }, [mapId, trpcClient, queryClient, dbClient, userId]);

  const tokenTemplateReferencesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getTokenTemplatesCollection({
      mapId,
      trpcClient,
      queryClient,
      dbClient,
      userId,
    });
  }, [mapId, trpcClient, queryClient, dbClient, userId]);

  const tokenTemplatesCollection = useMemo(
    () =>
      needsTokenLibrary
        ? getTokenTemplatesCollection({
            trpcClient,
            queryClient,
            dbClient,
            userId: userId ?? '',
          })
        : null,
    [trpcClient, queryClient, dbClient, userId, needsTokenLibrary]
  );

  const liveTokenInstances = useLiveQuery({
    query: (query) => {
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
  });
  const tokenTemplateReferences = useLiveQuery(
    () => tokenTemplateReferencesCollection
  );
  const tokenTemplates = useLiveQuery(() => tokenTemplatesCollection);

  const tokenTemplatesById = useMemo(() => {
    const templates = new Map<string, TokenTemplateWithAsset>();

    for (const template of tokenTemplates.data ?? []) {
      templates.set(template.id, template);
    }
    for (const template of tokenTemplateReferences.data ?? []) {
      templates.set(template.id, template);
    }

    return templates;
  }, [tokenTemplateReferences.data, tokenTemplates.data]);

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
    isTokenDataError: [
      liveTokenInstances,
      tokenTemplateReferences,
      tokenTemplates,
    ].some(
      (query) => query.isLoadingError || query.isCrashed || query.isSyncError
    ),
    isTokenDataLoading:
      liveTokenInstances.isLoading ||
      tokenTemplateReferences.isLoading ||
      tokenTemplates.isLoading,
    tokenInstancesCollection,
    tokenTemplates: tokenTemplates.data ?? [],
    tokenTemplatesById,
    tokens,
  };
}
