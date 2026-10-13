import { useLingui } from '@lingui/react/macro';
import { useMemo } from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import type {
  TileAppearance,
  TileDefinition,
} from '@/db/schemas/tile-definition/validation';
import { getTileCells } from '@/utils/tile-data';

export function useMapEditorTileData({
  activeTile,
  chunks,
  chunkAssetUrls,
  loadTiles,
  map,
}: {
  activeTile: TileDefinition | null;
  chunks: MapWithChunks['chunks'] | undefined;
  chunkAssetUrls: Record<string, string> | undefined;
  loadTiles: boolean;
  map: MapWithChunks | undefined;
}) {
  const { t } = useLingui();
  const uncategorized = t`Uncategorized`;
  const cells = useMemo(
    () =>
      getTileCells(
        map && loadTiles ? { ...map, chunks: chunks ?? [] } : undefined,
        uncategorized
      ),
    [map, chunks, uncategorized, loadTiles]
  );
  const tileAppearance = useMemo<TileAppearance | null>(() => {
    if (!activeTile) return null;
    const base = {
      name: activeTile.name,
      category: activeTile.category,
      color: activeTile.color,
    };
    if (activeTile.assetId)
      return {
        kind: 'texture',
        assetId: activeTile.assetId,
        width: activeTile.width,
        height: activeTile.height,
        ...base,
      };
    if (activeTile.character)
      return { kind: 'character', character: activeTile.character, ...base };
    return null;
  }, [activeTile]);
  const tileAssetUrls = useMemo(
    () => ({
      ...map?.tileAssetUrls,
      ...chunkAssetUrls,
      ...(activeTile?.assetId && activeTile.previewUrl
        ? { [activeTile.assetId]: activeTile.previewUrl }
        : {}),
    }),
    [map?.tileAssetUrls, chunkAssetUrls, activeTile]
  );
  return { cells, tileAppearance, tileAssetUrls };
}
