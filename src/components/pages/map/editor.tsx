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
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import { useMapDragHover } from '@/hooks/use-map-drag-hover';
import { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import { useMapEditorData } from '@/hooks/use-map-editor-data';
import { useMapNotes } from '@/hooks/use-map-notes';
import type { EditorTool } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import {
  MAP_CELL_SIZE,
  MIN_MAP_ZOOM,
  MAX_MAP_ZOOM,
  type GridBounds,
} from '@/utils/map-grid';
import {
  getTileCategoryGroups,
  getTileCells,
  getTileOptions,
} from '@/utils/tile-data';

import { DraggablesSidebar } from './draggables-library';
import { EditorFooter } from './editor-footer';
import { EditorTopbar } from './editor-topbar';
import {
  MapCanvas,
  type MapAreaBounds,
  type MapFocusRequest,
  type MapViewRequest,
} from './map-canvas';
import { MapDragPreview } from './map-drag-preview';
import { NewMapShell } from './new-map-shell';
import { TokenCharacterSheet } from './token-character-sheet';
import { TokenInstanceEditor } from './token-instance-editor';
import { UserSideBar } from './user-side-bar';

interface MapEditorProps {
  map?: MapWithChunks | undefined;
  newMap?: boolean;
}

const ZOOM_STEP = 0.1;

export default function MapEditor({ map, newMap = false }: MapEditorProps) {
  const { t } = useLingui();
  const { auth, queryClient, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });

  const canWrite = map?.accessRole === 'owner' || map?.accessRole === 'gm';
  const canPlaceToken = canWrite || map?.accessRole === 'player';
  const canCreateNote = canWrite || map?.accessRole === 'player';
  const canEditToken = canWrite || map?.accessRole === 'player';

  const [search, setSearch] = useState('');
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [viewRequest, setViewRequest] = useState<MapViewRequest | null>({
    nonce: 0,
    kind: 'fit',
  });
  const [viewportRange, setViewportRange] = useState<GridBounds | null>(null);
  const onViewportChange = useCallback((range: GridBounds) => {
    setViewportRange((previous) =>
      previous &&
      previous.minX === range.minX &&
      previous.minY === range.minY &&
      previous.maxX === range.maxX &&
      previous.maxY === range.maxY
        ? previous
        : range
    );
  }, []);
  const chunkInput = {
    mapId: map?.id ?? '',
    ...(viewportRange ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 }),
  };
  const chunkQuery = useQuery({
    ...trpc.map.getChunks.queryOptions(chunkInput, {
      trpc: { abortOnUnmount: true },
    }),
    enabled: !!map && !!viewportRange && !newMap,
    staleTime: Infinity,
    gcTime: 5 * 60 * 1000,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });
  const [tool, setTool] = useState<EditorTool>('select');

  const disableTokenDrag = tool === 'pan';
  const zoomIn = () =>
    setZoom((value) => Math.min(MAX_MAP_ZOOM, +(value + ZOOM_STEP).toFixed(2)));
  const zoomOut = () =>
    setZoom((value) => Math.max(MIN_MAP_ZOOM, +(value - ZOOM_STEP).toFixed(2)));
  const resetZoom = () => setZoom(1);

  const [pendingTokenTemplateId, setPendingTokenTemplateId] = useState<
    string | null
  >(null);
  const [tokenLibraryOpen, setTokenLibraryOpen] = useState(false);
  const canceledDrag = useRef(false);

  const dragHover = useMapDragHover();
  const { finishDrag } = dragHover;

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

  const { notes, notesByPosition, notesCollection } = useMapNotes({
    mapId: newMap ? undefined : map?.id,
    accessRole: map?.accessRole,
  });

  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(
    null
  );

  const {
    applyTokenDrop,
    canRedo,
    canUndo,
    closeTokenEditor,
    closeTokenViewer,
    createNote,
    deleteNote,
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
    updateNote,
    updateToken,
    viewingTokenId,
    viewToken,
  } = useMapEditorActions({
    canCreateNote,
    canEditToken,
    canPlaceToken,
    canWrite,
    mapId: map?.id,
    notesCollection,
    tokenInstancesCollection,
    tokenTemplatesById,
    tokens,
  });

  const uncategorized = t`Uncategorized`;
  const cells = useMemo(
    () =>
      getTileCells(
        map ? { ...map, chunks: chunkQuery.data ?? [] } : undefined,
        uncategorized
      ),
    [map, chunkQuery.data, uncategorized]
  );

  const tileOptions = useMemo(() => getTileOptions(cells), [cells]);
  const tileCategories = useMemo(
    () => getTileCategoryGroups(tileOptions, search),
    [tileOptions, search]
  );
  const focusNote = (note: Note) => {
    const cell = cells.find(
      (candidate) => candidate.x === note.posX && candidate.y === note.posY
    );
    selectCell(
      cell ?? {
        key: `${note.posX}:${note.posY}`,
        x: note.posX,
        y: note.posY,
        layer: '',
        label: '',
        category: '',
        color: '',
      }
    );
    setFocusRequest({ nonce: Date.now(), x: note.posX, y: note.posY });
  };

  const sidebarProps = {
    canCreateNote,
    canManageNotes: canWrite,
    map,
    notes,
    onCreateNote: createNote,
    onDeleteNote: deleteNote,
    onFocusNote: focusNote,
    onUpdateNote: updateNote,
    selectedCell,
    userId: auth?.user.id,
  };
  const tileLibraryProps = {
    background: !newMap && map && canWrite ? { map } : undefined,
    canPlaceToken,
    categories: tileCategories,
    onOpenChange: setTokenLibraryOpen,
    onSelectTokenTemplate: (templateId: string) => {
      setPendingTokenTemplateId(templateId);
      setTokenLibraryOpen(false);
    },
    open: tokenLibraryOpen,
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
    if (!canceledDrag.current) applyTokenDrop(drop);
  };

  useHotkeys([
    {
      hotkey: 'Escape',
      callback: (event) => {
        if (
          event.target instanceof HTMLElement &&
          event.target.closest('[role=dialog]')
        )
          return;
        setPendingTokenTemplateId(null);
        selectCell(null);
      },
    },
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
        redo();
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

  const handlePlaceToken = useCallback(
    (position: DragPoint) => {
      if (!pendingTokenTemplateId) return false;
      if (!placeToken(pendingTokenTemplateId, position)) return false;

      setPendingTokenTemplateId(null);
      setTokenLibraryOpen(false);
      return true;
    },
    [pendingTokenTemplateId, placeToken]
  );

  const handleNavigationStart = useCallback(() => {
    canceledDrag.current = true;
    setPendingTokenTemplateId(null);
    finishDrag();
  }, [finishDrag]);

  const { mutateAsync: setMapBounds } = useMutation(
    trpc.map.setBounds.mutationOptions()
  );
  const handleSetBounds = useCallback(
    async (bounds: MapAreaBounds) => {
      if (!map) return;
      try {
        await setMapBounds({ mapId: map.id, ...bounds });
        await queryClient.invalidateQueries({
          queryKey: trpc.map.getMapById.pathKey(),
        });
        toast.success(t`Active area updated`);
      } catch (error) {
        if (Error.isError(error))
          toast.error(t`Error during action`, {
            description: error.message,
          });
      }
    },
    [map, setMapBounds, queryClient, t, trpc.map.getMapById]
  );

  return (
    <div className='fixed inset-0 z-50 flex min-h-svh flex-col overflow-hidden bg-[#07090b] text-zinc-100 scheme-dark'>
      <EditorTopbar mapName={map?.name} newMap={newMap} mapId={map?.id} />

      <DndContext
        autoScroll={false}
        id='map-editor-dnd'
        onDragCancel={dragHover.finishDrag}
        onDragEnd={handleDragEnd}
        onDragMove={dragHover.onDragMove}
        onDragStart={(event) => {
          canceledDrag.current = false;
          setPendingTokenTemplateId(null);
          dragHover.onDragStart(event);
        }}
        sensors={sensors}>
        <div className='absolute inset-0'>
          <UserSideBar {...sidebarProps} />

          <main className='absolute inset-0 bg-[#030405]'>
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
                map={map}
                viewRequest={viewRequest}
                onViewportChange={onViewportChange}
                onZoomChange={setZoom}
                onNavigationStart={handleNavigationStart}
                canEditGmTokens={canWrite}
                canRemove={canWrite}
                canWrite={canEditToken}
                cells={cells}
                disableTokenDrag={disableTokenDrag}
                focusRequest={focusRequest}
                notesByPosition={notesByPosition}
                panMode={tool === 'pan'}
                rightClickPans={tool === 'select'}
                showGrid={showGrid}
                zoom={zoom}
                onEditToken={editToken}
                onPlaceToken={canPlaceToken ? handlePlaceToken : undefined}
                onRemoveToken={removeToken}
                onRotateToken={rotateToken}
                onSelectCell={selectCell}
                onSelectToken={selectToken}
                onSetBounds={canWrite ? handleSetBounds : undefined}
                onViewToken={viewToken}
                selectedCell={selectedCell}
                selectedTokenId={selectedTokenId}
                tokens={tokens}
              />
            )}
            {map &&
            viewportRange &&
            (chunkQuery.isPending || chunkQuery.isError) ? (
              <div
                role={chunkQuery.isError ? 'alert' : 'status'}
                className='absolute bottom-40 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-slate-600 bg-slate-950/95 px-3 py-2 text-sm'>
                {chunkQuery.isError
                  ? t`Tiles could not be loaded. This area may contain content.`
                  : t`Loading tiles…`}
                {chunkQuery.isError ? (
                  <Button
                    variant='outline'
                    className='min-h-11'
                    onClick={() =>
                      void chunkQuery.refetch()
                    }>{t`Retry`}</Button>
                ) : null}
              </div>
            ) : null}
            {pendingTokenTemplateId ? (
              <div className='absolute top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-sky-500 bg-slate-950 px-3 py-1 text-sm'>
                {t`Choose a cell to place the token`}
                <Button
                  variant='ghost'
                  className='min-h-11'
                  onClick={() =>
                    setPendingTokenTemplateId(null)
                  }>{t`Cancel`}</Button>
              </div>
            ) : null}
          </main>

          <DraggablesSidebar {...tileLibraryProps} />
        </div>
        <DragOverlay>
          <MapDragPreview
            size={MAP_CELL_SIZE * zoom * 0.8}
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
        onFit={() => setViewRequest({ nonce: Date.now(), kind: 'fit' })}
        onOrigin={() => setViewRequest({ nonce: Date.now(), kind: 'origin' })}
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
          setEdit={canEditToken ? editToken : undefined}
        />
      ) : null}
    </div>
  );
}
