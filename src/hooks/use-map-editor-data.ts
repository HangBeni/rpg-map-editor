import { inArray, useLiveQuery } from '@tanstack/react-db';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useMemo, useRef } from 'react';

import {
  getMapTokenInstancesCollection,
  type MapTokenInstancesCollection,
} from '@/collections/token-instances';
import { getMapTokenTemplateReferencesCollection } from '@/collections/token-template-references';
import { createTokenTemplatesCollection } from '@/collections/token-templates';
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
  const { auth, queryClient, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const mapId = newMap ? undefined : map?.id;
  const accessRole = map?.accessRole;
  const userId = auth?.user.id;

  const tokenInstancesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getMapTokenInstancesCollection({
      mapId,
      queryClient,
      trpc,
      userId,
    });
  }, [mapId, queryClient, trpc, userId]);

  const tokenTemplateReferencesCollection = useMemo(() => {
    if (!mapId || !userId) return null;

    return getMapTokenTemplateReferencesCollection({
      mapId,
      queryClient,
      trpc,
      userId,
    });
  }, [mapId, queryClient, trpc, userId]);

  const tokenTemplatesCollection = useMemo(
    () => createTokenTemplatesCollection({ queryClient, trpc }),
    [queryClient, trpc]
  );

  const liveTokenInstances = useLiveQuery(
    (query) => {
      if (!tokenInstancesCollection || !accessRole) return null;

      return query
        .from({ token: tokenInstancesCollection })
        .where(({ token }) =>
          inArray(token.visibility, [
            ...getReadableTokenVisibilities(accessRole),
          ])
        );
    },
    [accessRole, tokenInstancesCollection]
  );
  const tokenTemplateReferences = useLiveQuery(
    () => tokenTemplateReferencesCollection,
    [tokenTemplateReferencesCollection]
  );
  const tokenTemplates = useLiveQuery(tokenTemplatesCollection);

  const tokenTemplatesById = useMemo(() => {
    const templates = new Map<string, TokenTemplateWithAsset>();

    for (const template of tokenTemplates.data) {
      templates.set(template.id, template);
    }
    for (const template of tokenTemplateReferences.data ?? []) {
      templates.set(template.id, template);
    }

    return templates;
  }, [tokenTemplateReferences.data, tokenTemplates.data]);

  const referenceSyncSignature = useMemo(() => {
    if (!mapId) return null;

    const readableTemplateIds = [
      ...new Set(
        (liveTokenInstances.data ?? []).map((token) => token.templateId)
      ),
    ].sort();
    const loadedReferenceIds = [
      ...new Set(
        (tokenTemplateReferences.data ?? []).map((template) => template.id)
      ),
    ].sort();
    const referencesMatch =
      readableTemplateIds.length === loadedReferenceIds.length &&
      readableTemplateIds.every(
        (templateId, index) => templateId === loadedReferenceIds[index]
      );

    return referencesMatch ? null : `${mapId}:${readableTemplateIds.join(',')}`;
  }, [liveTokenInstances.data, mapId, tokenTemplateReferences.data]);
  const lastRequestedTemplateSignature = useRef<string | null>(null);

  // If the reference sync signature changes, we need to refetch the token template references collection.
  useEffect(() => {
    if (!referenceSyncSignature) {
      lastRequestedTemplateSignature.current = null;
      return;
    }

    if (
      !tokenTemplateReferencesCollection ||
      lastRequestedTemplateSignature.current === referenceSyncSignature
    ) {
      return;
    }

    lastRequestedTemplateSignature.current = referenceSyncSignature;
    void tokenTemplateReferencesCollection.utils
      .refetch({
        throwOnError: true,
      })
      .catch(() => undefined);
  }, [referenceSyncSignature, tokenTemplateReferencesCollection]);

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
      liveTokenInstances.isError ||
      tokenTemplateReferences.isError ||
      tokenTemplates.isError,
    isTokenDataLoading:
      liveTokenInstances.isLoading ||
      tokenTemplateReferences.isLoading ||
      tokenTemplates.isLoading,
    tokenInstancesCollection,
    tokenTemplates: tokenTemplates.data,
    tokenTemplatesById,
    tokens,
  };
}
