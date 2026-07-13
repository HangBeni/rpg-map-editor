import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { useMemo, useState } from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import { useMapDragHover } from '@/hooks/use-map-drag-hover';
import { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import { useMapEditorData } from '@/hooks/use-map-editor-data';
import {
  getTileCategoryGroups,
  getTileCells,
  getTileOptions,
} from '@/utils/tile-data';

import { DraggablesSidebar } from './draggables-library';
import { EditorFooter } from './editor-footer';
import { EditorTopbar } from './editor-topbar';
import { MapCanvas } from './map-canvas';
import { MapDragPreview } from './map-drag-preview';
import { NewMapShell } from './new-map-shell';
import { UserSideBar } from './user-side-bar';

interface MapEditorProps {
  map?: MapWithChunks | undefined;
  newMap?: boolean;
}

export default function MapEditor({
  map = undefined,
  newMap = false,
}: MapEditorProps) {
  const { t } = useLingui();
  const [search, setSearch] = useState('');
  const dragHover = useMapDragHover();
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 4,
      },
    })
  );

  const {
    tokenInstancesCollection,
    tokenTemplates,
    tokenTemplatesById,
    tokens,
  } = useMapEditorData({ map, newMap });

  const {
    applyTokenDrop,
    removeToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectToken,
  } = useMapEditorActions({
    mapId: map?.id,
    tokenInstancesCollection,
    tokenTemplatesById,
    tokens,
  });

  const cells = useMemo(() => getTileCells(map, t`Uncategorized`), [map, t]);

  const tileOptions = useMemo(() => getTileOptions(cells), [cells]);
  const tileCategories = useMemo(
    () => getTileCategoryGroups(tileOptions, search),
    [tileOptions, search]
  );
  const sidebarProps = {
    selectedCell,
  };
  const tileLibraryProps = {
    categories: tileCategories,
    search,
    setSearch,
    templates: tokenTemplates,
    tileCount: tileOptions.length,
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const drop = dragHover.getDrop(event);
    dragHover.finishDrag();
    applyTokenDrop(drop);
  };

  return (
    <div className='fixed inset-0 z-50 flex min-h-svh flex-col overflow-hidden bg-[#07090b] text-zinc-100'>
      <EditorTopbar mapName={map?.name} newMap={newMap} />

      <DndContext
        autoScroll={false}
        id='map-editor-dnd'
        onDragCancel={dragHover.finishDrag}
        onDragEnd={handleDragEnd}
        onDragMove={dragHover.onDragMove}
        onDragStart={dragHover.onDragStart}
        sensors={sensors}>
        <div className='flex min-h-0 flex-1'>
          <UserSideBar {...sidebarProps} />

          <main className='relative min-w-0 flex-1 bg-[#030405]'>
            {newMap || !map ? (
              <NewMapShell />
            ) : (
              <MapCanvas
                cells={cells}
                height={map.height}
                onRemoveToken={removeToken}
                onSelectCell={selectCell}
                onSelectToken={selectToken}
                selectedCell={selectedCell}
                selectedTokenId={selectedTokenId}
                tokens={tokens}
                width={map.width}
              />
            )}
          </main>

          <DraggablesSidebar {...tileLibraryProps} />
        </div>
        <DragOverlay>
          <MapDragPreview
            canceling={dragHover.cancelingTemplateDrop}
            dragData={dragHover.activeDragData}
          />
        </DragOverlay>
      </DndContext>

      <EditorFooter />
    </div>
  );
}
