import { type Collection, inArray, useLiveQuery } from '@tanstack/react-db';
import { useRouteContext } from '@tanstack/react-router';
import { useMemo } from 'react';

import {
  createMapTokenInstancesCollection,
  type MapTokenInstancesCollection,
} from '@/collections/token-instances';
import { createTokenTemplatesCollection } from '@/collections/token-templates';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type { TokenTemplateWithAsset } from '@/db/schemas/token-template/validation';
import { getReadableTokenVisibilities } from '@/utils/token-instance';

type ReadableTokenCollection = Collection<
  PlacedToken,
  string,
  Record<string, never>
>;

interface UseMapEditorDataOptions {
  map: MapWithChunks | undefined;
  newMap: boolean;
}

export function useMapEditorData({ map, newMap }: UseMapEditorDataOptions): {
  tokenInstancesCollection: MapTokenInstancesCollection | null;
  tokenTemplates: TokenTemplateWithAsset[];
  tokenTemplatesById: ReadonlyMap<string, TokenTemplateWithAsset>;
  tokens: PlacedToken[];
} {
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const mapId = newMap ? undefined : map?.id;
  const accessRole = map?.accessRole;

  const tokenInstancesCollection = useMemo(() => {
    if (!mapId) return null;

    return createMapTokenInstancesCollection({
      mapId,
      queryClient,
      trpc,
    });
  }, [mapId, queryClient, trpc]);

  const liveTokenInstancesCollection =
    tokenInstancesCollection as ReadableTokenCollection | null;

  const tokenTemplatesCollection = useMemo(
    () => createTokenTemplatesCollection({ queryClient, trpc }),
    [queryClient, trpc]
  );

  const { data: liveTokens } = useLiveQuery(
    (query) => {
      if (!liveTokenInstancesCollection || !accessRole) return null;

      return query
        .from({ token: liveTokenInstancesCollection })
        .where(({ token }) =>
          inArray(token.visibility, [
            ...getReadableTokenVisibilities(accessRole),
          ])
        );
    },
    [accessRole, liveTokenInstancesCollection]
  );
  const { data: tokenTemplates } = useLiveQuery(tokenTemplatesCollection);

  const tokenTemplatesById = useMemo(
    () =>
      new Map(
        tokenTemplates.map((template) => [template.id, template] as const)
      ),
    [tokenTemplates]
  );

  return {
    tokenInstancesCollection,
    tokenTemplates,
    tokenTemplatesById,
    tokens: liveTokens ?? [],
  };
}
