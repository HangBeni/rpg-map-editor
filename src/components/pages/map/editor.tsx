import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { useHotkeys } from '@tanstack/react-hotkeys';
import { useMemo, useState } from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import { useMapDragHover } from '@/hooks/use-map-drag-hover';
import { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import { useMapEditorData } from '@/hooks/use-map-editor-data';
import { useMapPresence } from '@/hooks/use-map-presence';
import { useIsMobile } from '@/hooks/use-mobile';
import type { EditorTool } from '@/utils/editor-types';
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

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.1;

export default function MapEditor({ map, newMap = false }: MapEditorProps) {
  const { t } = useLingui();
  const isMobile = useIsMobile();
  const canWrite = map?.accessRole === 'owner' || map?.accessRole === 'gm';
  const [search, setSearch] = useState('');
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [tool, setTool] = useState<EditorTool>('select');
  const disableTokenDrag = tool === 'pan';
  const zoomIn = () =>
    setZoom((value) => Math.min(ZOOM_MAX, +(value + ZOOM_STEP).toFixed(2)));
  const zoomOut = () =>
    setZoom((value) => Math.max(ZOOM_MIN, +(value - ZOOM_STEP).toFixed(2)));
  const resetZoom = () => setZoom(1);
  const [pendingTokenTemplateId, setPendingTokenTemplateId] = useState<
    string | null
  >(null);
  const [tokenLibraryOpen, setTokenLibraryOpen] = useState<boolean | undefined>(
    undefined
  );
  const dragHover = useMapDragHover();
  const presence = useMapPresence({
    mapId: newMap ? undefined : map?.id,
  });
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 4,
      },
    })
  );

  const {
    isTokenDataError,
    isTokenDataLoading,
    tokenInstancesCollection,
    tokenTemplates,
    tokenTemplatesById,
    tokens,
  } = useMapEditorData({ map, newMap });

  const {
    applyTokenDrop,
    canRedo,
    canUndo,
    closeTokenEditor,
    closeTokenViewer,
    editingTokenId,
    editToken,
    placeToken,
    redo,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectToken,
    undo,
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

  const uncategorized = t`Uncategorized`;
  const cells = useMemo(
    () => getTileCells(map, uncategorized),
    [map, uncategorized]
  );

  const tileOptions = useMemo(() => getTileOptions(cells), [cells]);
  const tileCategories = useMemo(
    () => getTileCategoryGroups(tileOptions, search),
    [tileOptions, search]
  );
  const sidebarProps = {
    map,
    selectedCell,
  };
  const tileLibraryProps = {
    background: !newMap && map && canWrite ? { map } : undefined,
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

  useHotkeys([
    {
      hotkey: 'Mod+Z',
      callback: (event) => {
        event.preventDefault();
        undo();
      },
    },
    {
      hotkey: 'Mod+Y',
      callback: (event) => {
        event.preventDefault();
        undo();
      },
    },
    {
      hotkey: 'Mod+Shift+Z',
      callback: (event) => {
        event.preventDefault();
        redo();
      },
    },
  ]);

  const handlePlaceToken = (position: DragPoint) => {
    if (!isMobile || !pendingTokenTemplateId) return false;
    if (!placeToken(pendingTokenTemplateId, position)) return false;

    setPendingTokenTemplateId(null);
    setTokenLibraryOpen(false);
    return true;
  };

  return (
    <div className='fixed inset-0 z-50 flex min-h-svh flex-col overflow-hidden bg-[#07090b] text-zinc-100'>
      <EditorTopbar
        mapName={map?.name}
        newMap={newMap}
        presence={newMap || !map ? undefined : presence}
      />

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
            {isTokenDataLoading ? (
              <div className='absolute inset-0 z-40 grid place-items-center bg-[#030405]'>
                <div className='animate-pulse text-sm font-medium text-zinc-300'>
                  {t`Loading live tokens…`}
                </div>
              </div>
            ) : null}
            {isTokenDataError ? (
              <div
                className='absolute top-3 right-3 left-3 z-40 rounded-md border border-rose-400/60 bg-rose-950/95 px-3 py-2 text-sm text-rose-100 shadow-lg'
                role='alert'>
                {t`Live token synchronization failed. Reload the map to retry.`}
              </div>
            ) : null}
            {newMap || !map ? (
              <NewMapShell />
            ) : (
              <MapCanvas
                backgroundUrl={map.backgroundUrl}
                canWrite={canWrite}
                cells={cells}
                disableTokenDrag={disableTokenDrag}
                height={map.height}
                panMode={tool === 'pan'}
                showGrid={showGrid}
                zoom={zoom}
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

      <EditorFooter
        canRedo={canRedo}
        canUndo={canUndo}
        mapId={map?.id}
        onRedo={redo}
        onResetZoom={resetZoom}
        onToolChange={setTool}
        onToggleGrid={() => setShowGrid((value) => !value)}
        onUndo={undo}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        showGrid={showGrid}
        tool={tool}
        zoom={zoom}
      />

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
