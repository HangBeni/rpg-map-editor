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
import { useIsMobile } from '@/hooks/use-mobile';
import type { DragPoint } from '@/utils/map-dnd';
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
import { TokenCharacterSheet } from './token-character-sheet';
import { TokenInstanceEditor } from './token-instance-editor';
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
  const isMobile = useIsMobile();
  const canWrite = map?.accessRole === 'owner' || map?.accessRole === 'gm';
  const [search, setSearch] = useState('');
  const [pendingTokenTemplateId, setPendingTokenTemplateId] = useState<
    string | null
  >(null);
  const [tokenLibraryOpen, setTokenLibraryOpen] = useState<boolean | undefined>(
    undefined
  );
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
    closeTokenEditor,
    closeTokenViewer,
    editingTokenId,
    editToken,
    placeToken,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectToken,
    updateToken,
    viewingTokenId,
    viewToken,
  } = useMapEditorActions({
    canWrite,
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
    canWrite,
    categories: tileCategories,
    onOpenChange: isMobile ? setTokenLibraryOpen : undefined,
    onSelectTokenTemplate: isMobile
      ? (templateId: string) => {
          setPendingTokenTemplateId(templateId);
          setTokenLibraryOpen(false);
        }
      : undefined,
    open: isMobile ? tokenLibraryOpen : undefined,
    search,
    setSearch,
    templates: tokenTemplates,
    tileCount: tileOptions.length,
  };
  const editingToken = useMemo(
    () => tokens.find((token) => token.id === editingTokenId),
    [tokens, editingTokenId]
  );
  const viewingToken = useMemo(
    () => tokens.find((token) => token.id === viewingTokenId),
    [tokens, viewingTokenId]
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const drop = dragHover.getDrop(event);
    dragHover.finishDrag();
    applyTokenDrop(drop);
  };

  const handlePlaceToken = (position: DragPoint) => {
    if (!isMobile || !pendingTokenTemplateId) return false;
    if (!placeToken(pendingTokenTemplateId, position)) return false;

    setPendingTokenTemplateId(null);
    setTokenLibraryOpen(false);
    return true;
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
                canWrite={canWrite}
                cells={cells}
                height={map.height}
                onEditToken={editToken}
                onPlaceToken={canWrite ? handlePlaceToken : undefined}
                onRemoveToken={removeToken}
                onRotateToken={rotateToken}
                onSelectCell={selectCell}
                onSelectToken={selectToken}
                onViewToken={viewToken}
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

      {map && editingToken ? (
        <TokenInstanceEditor
          key={editingToken.id}
          onClose={closeTokenEditor}
          onSave={updateToken}
          token={editingToken}
        />
      ) : null}

      {map && viewingToken ? (
        <TokenCharacterSheet
          key={viewingToken.id}
          onClose={closeTokenViewer}
          token={viewingToken}
          setEdit={canWrite ? editToken : undefined}
        />
      ) : null}
    </div>
  );
}
