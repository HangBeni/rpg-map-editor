import { useLingui } from '@lingui/react/macro';
import { useMemo, useState } from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { ParsedCell } from '@/utils/editor-types';
import {
  getTileCategoryGroups,
  getTileCells,
  getTileOptions,
} from '@/utils/tile-data';

import { EditorFooter } from './editor-footer';
import { EditorSidebar } from './editor-sidebar';
import { EditorTopbar } from './editor-topbar';
import { MapCanvas } from './map-canvas';
import { NewMapShell } from './new-map-shell';
import { TileLibrary } from './tile-library';

interface MapEditorProps {
  map: MapWithChunks | undefined;
  mapId: string;
  newMap: boolean;
}

export default function MapEditor({ map, mapId, newMap }: MapEditorProps) {
  const { t } = useLingui();
  const [search, setSearch] = useState('');
  const [selectedCell, setSelectedCell] = useState<ParsedCell | null>(null);

  const uncategorized = t`Uncategorized`;
  const mapWidth = map?.width ?? 24;
  const mapHeight = map?.height ?? 18;
  const chunkCount = map?.chunks.length ?? 0;
  const cells = useMemo(
    () => getTileCells(map, uncategorized),
    [map, uncategorized]
  );
  const tileOptions = useMemo(() => getTileOptions(cells), [cells]);
  const tileCategories = useMemo(
    () => getTileCategoryGroups(tileOptions, search),
    [tileOptions, search]
  );
  const layerCount = new Set(cells.map((cell) => cell.layer)).size;

  return (
    <div
      className='fixed inset-0 z-50 flex min-h-svh flex-col overflow-hidden bg-[#07090b] text-zinc-100'
      data-map-id={mapId}>
      <EditorTopbar mapName={map?.name} newMap={newMap} />

      <div className='flex min-h-0 flex-1'>
        <EditorSidebar
          chunkCount={chunkCount}
          layerCount={layerCount}
          mapHeight={mapHeight}
          mapWidth={mapWidth}
          selectedCell={selectedCell}
          tileCount={cells.length}
        />

        <main className='relative min-w-0 flex-1 overflow-hidden bg-[#030405]'>
          <div className='absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(34,197,94,0.12),transparent_42%)]' />
          {newMap ? (
            <NewMapShell />
          ) : (
            <MapCanvas
              cells={cells}
              height={mapHeight}
              onSelectCell={setSelectedCell}
              selectedCell={selectedCell}
              width={mapWidth}
            />
          )}
        </main>

        <TileLibrary
          categories={tileCategories}
          search={search}
          setSearch={setSearch}
          tileCount={tileOptions.length}
        />
      </div>

      <EditorFooter />
    </div>
  );
}
