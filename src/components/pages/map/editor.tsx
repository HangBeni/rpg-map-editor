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
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';

import { useMapEditorNotesPanel } from '@/components/pages/map/use-map-editor-notes-panel';
import { useMapEditorTileData } from '@/components/pages/map/use-map-editor-tile-data';
import { useMapTileLibrary } from '@/components/pages/map/use-map-tile-library';
import { useMapTilePainting } from '@/components/pages/map/use-map-tile-painting';
import { Button } from '@/components/ui/button';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { TileDefinition } from '@/db/schemas/tile-definition/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { useMapDragHover } from '@/hooks/use-map-drag-hover';
import { useMapEditorActions } from '@/hooks/use-map-editor-actions';
import { useMapEditorData } from '@/hooks/use-map-editor-data';
import { useMapNotes } from '@/hooks/use-map-notes';
import type { EditorTool } from '@/utils/editor-types';
import { getClientPoint, type DragPoint } from '@/utils/map-dnd';
import { isTokenVisibleThroughFog } from '@/utils/map-fog';
import {
  MAP_CELL_SIZE,
  MIN_MAP_ZOOM,
  MAX_MAP_ZOOM,
  type GridBounds,
} from '@/utils/map-grid';
import { canActOnToken } from '@/utils/token-instance';

import { DraggablesSidebar } from './draggables-library';
import { EditorToolbar } from './editor-footer';
import { EditorTopbar } from './editor-topbar';
import { FogPanel } from './fog-panel';
import { GmHelperNoteDialog } from './gm-helper-note-dialog';
import { GmSessionPresentation } from './gm-session-presentation';
import {
  MapCanvas,
  type MapFocusRequest,
  type MapViewRequest,
} from './map-canvas';
import type { MapAreaBounds } from './map-canvas-area';
import { MapDragPreview } from './map-drag-preview';
import { NewMapShell } from './new-map-shell';
import { TokenCharacterSheet } from './token-character-sheet';
import { TokenInstanceEditor } from './token-instance-editor';
import { TokenRemoveConfirmationDialog } from './token-remove-confirmation-dialog';
import { useMapFog } from './use-map-fog';
import { useMapGmHelpers } from './use-map-gm-helpers';
import { UserSideBar } from './user-side-bar';

interface MapEditorProps {
  map?: MapWithChunks | undefined;
  newMap?: boolean;
  playMode?: boolean;
  sessionId?: string;
  sessionControls?: ReactNode;
  sessionToolbar?: 'open' | 'closed';
  sessionShowTiles?: boolean;
  sessionExpiresAt?: Date;
  sessionCurrentMapId?: string | null;
  changingTileVisibility?: boolean;
  onSessionTileVisibilityChange?: (show: boolean) => void;
}

const ZOOM_STEP = 0.1;

export default function MapEditor({
  map,
  newMap = false,
  playMode = false,
  sessionId,
  sessionControls,
  sessionToolbar,
  sessionShowTiles = false,
  sessionExpiresAt,
  sessionCurrentMapId,
  changingTileVisibility = false,
  onSessionTileVisibilityChange,
}: MapEditorProps) {
  const { t } = useLingui();
  const { auth, queryClient, trpc } = useRouteContext({
    from: '/_protected',
  });

  const canWrite = map?.accessRole === 'owner' || map?.accessRole === 'gm';
  const canPlaceToken = canWrite || map?.accessRole === 'player';
  const canCreateNote = !playMode && (canWrite || map?.accessRole === 'player');
  const canEditToken = canWrite || map?.accessRole === 'player';
  const gmHelpers = useMapGmHelpers(map, canWrite);
  const { cancel: cancelGmPlacement } = gmHelpers;
  const canEditPlacedToken = useCallback(
    (token: PlacedToken) =>
      canActOnToken(map?.kind, map?.accessRole, token, auth?.user.id),
    [map?.kind, map?.accessRole, auth?.user.id]
  );

  const [search, setSearch] = useState('');
  const [showGrid, setShowGrid] = useState(true);
  const [showHelperNotes, setShowHelperNotes] = useState(true);
  const [savedMapShowTiles, setShowTiles] = useState(false);
  const showTiles = playMode ? sessionShowTiles : savedMapShowTiles;
  const loadTiles = !playMode || showTiles;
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
  const { data, isPending, isError, isSuccess, refetch, isFetching } = useQuery(
    {
      ...trpc.map.getChunks.queryOptions(chunkInput, {
        trpc: { abortOnUnmount: true },
      }),
      enabled: !!map && !!viewportRange && !newMap && loadTiles,
      placeholderData: keepPreviousData,
      staleTime: playMode ? 0 : Infinity,
      gcTime: 5 * 60 * 1000,
      refetchOnWindowFocus: 'always',
      refetchOnReconnect: 'always',
    }
  );
  const [tool, setTool] = useState<EditorTool>('select');
  const changeTool = useCallback(
    (next: Parameters<typeof setTool>[0]) => {
      cancelGmPlacement();
      setTool(next);
    },
    [cancelGmPlacement]
  );
  const fog = useMapFog(map, changeTool);
  const [activeTileId, setActiveTileId] = useState<string | null>(null);
  const tileDefinitionsQuery = useQuery({
    ...trpc.tileDefinition.list.queryOptions(),
    enabled: !playMode,
  });
  const tileDefinitions = tileDefinitionsQuery.data ?? [];
  const activeTile =
    tileDefinitions.find((tile) => tile.id === activeTileId) ?? null;

  const disableTokenDrag = tool !== 'select' || gmHelpers.placing;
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
    tokens: allTokens,
  } = useMapEditorData({ map, newMap });

  const tokens = useMemo(
    () =>
      allTokens.filter(
        (token) => fog.canManage || isTokenVisibleThroughFog(token, fog.hidden)
      ),
    [allTokens, fog.hidden, fog.canManage]
  );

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
    record,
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
    accessRole: map?.accessRole,
    mapKind: map?.kind,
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

  const { cells, tileAppearance, tileAssetUrls } = useMapEditorTileData({
    activeTile,
    chunks: data?.chunks,
    chunkAssetUrls: data?.tileAssetUrls,
    loadTiles,
    map,
  });
  const {
    handleCreateTile,
    handleDeleteTile,
    handleSelectTile,
    handleUpdateTile,
    handleUploadTileAsset,
    invalidateTileLibrary,
    showTileError,
  } = useMapTileLibrary({
    canWrite,
    setActiveTileId,
    setPendingTokenTemplateId,
    setTool: changeTool,
  });
  const handleTileStroke = useMapTilePainting({
    map,
    record,
    showTileError,
  });
  const sidebarProps = useMapEditorNotesPanel({
    actions: { createNote, deleteNote, selectCell, updateNote },
    canCreateNote,
    canWrite,
    cells,
    map,
    notes,
    playMode,
    selectedCell,
    setFocusRequest,
    userId: auth?.user.id,
  });
  const tileLibraryProps = {
    background: !newMap && map && canWrite ? { map } : undefined,
    canPlaceToken,
    activeTileId: activeTile?.id ?? null,
    onCreateTile: handleCreateTile,
    onComplexTileCreated: async (tile: TileDefinition) => {
      queryClient.setQueryData<TileDefinition[]>(
        trpc.tileDefinition.list.queryKey(),
        (current) => [
          ...(current ?? []).filter((item) => item.id !== tile.id),
          tile,
        ]
      );
      await Promise.all([
        invalidateTileLibrary(),
        queryClient.invalidateQueries({
          queryKey: trpc.asset.list.queryKey(),
        }),
      ]);
    },
    onDeleteTile: handleDeleteTile,
    onOpenChange: setTokenLibraryOpen,
    onSelectTile: handleSelectTile,
    onSelectTokenTemplate: (templateId: string) => {
      gmHelpers.cancel();
      setPendingTokenTemplateId(templateId);
      setTool('select');
      setTokenLibraryOpen(false);
    },
    onUploadTileAsset: handleUploadTileAsset,
    onUpdateTile: handleUpdateTile,
    isError: tileDefinitionsQuery.isError,
    isLoading: tileDefinitionsQuery.isPending,
    onRetry: async () => {
      await tileDefinitionsQuery.refetch();
    },
    open: tokenLibraryOpen,
    search,
    setSearch,
    templates: tokenTemplates,
    tiles: tileDefinitions,
  };
  const editingToken = useMemo(
    () => tokens.find((token) => token.id === editingTokenId),
    [tokens, editingTokenId]
  );
  const viewingToken = useMemo(
    () => tokens.find((token) => token.id === viewingTokenId),
    [tokens, viewingTokenId]
  );
  const [deleteTokenId, setDeleteTokenId] = useState<string | null>(null);
  const deletingToken = tokens.find((token) => token.id === deleteTokenId);
  const requestRemoveToken = (tokenId: string) => {
    const token = tokens.find((candidate) => candidate.id === tokenId);
    if (
      !token ||
      !canActOnToken(map?.kind, map?.accessRole, token, auth?.user.id, 'delete')
    )
      return;
    if (playMode) setDeleteTokenId(tokenId);
    else removeToken(tokenId);
  };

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
        if (playMode) return;
        event.preventDefault();
        undo();
      },
    },
    {
      hotkey: 'Mod+Y',
      callback: (event) => {
        if (playMode) return;
        event.preventDefault();
        redo();
      },
    },
    {
      hotkey: 'Mod+Shift+Z',
      callback: (event) => {
        if (playMode) return;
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
    <div
      data-play-mode={playMode || undefined}
      className='fixed inset-0 z-50 flex min-h-svh flex-col overflow-hidden bg-[#07090b] text-zinc-100 scheme-dark'>
      <EditorTopbar
        mapName={map?.name}
        newMap={newMap}
        mapId={map?.id}
        expiresAt={sessionExpiresAt}
        sessionId={sessionId}
      />

      {map?.accessRole !== 'player' && sessionControls}
      <DndContext
        autoScroll={false}
        id='map-editor-dnd'
        onDragCancel={dragHover.finishDrag}
        onDragEnd={handleDragEnd}
        onDragMove={dragHover.onDragMove}
        onDragStart={(event) => {
          gmHelpers.cancel();
          canceledDrag.current = false;
          setPendingTokenTemplateId(null);
          dragHover.onDragStart(event);
        }}
        sensors={sensors}>
        <div className='absolute inset-0'>
          <UserSideBar {...sidebarProps} />
          <FogPanel fog={fog} tool={tool} setTool={changeTool} />

          <main className='absolute inset-0 bg-[#030405]'>
            {isTokenDataLoading && (
              <div className='absolute inset-0 z-40 grid place-items-center bg-[#030405]'>
                <div className='animate-pulse text-sm font-medium text-zinc-300'>
                  {t`Loading live tokens…`}
                </div>
              </div>
            )}
            {isTokenDataError && (
              <div
                className='absolute top-3 right-3 left-3 z-40 rounded-md border border-rose-400/60 bg-rose-950/95 px-3 py-2 text-sm text-rose-100 shadow-lg'
                role='alert'>
                {t`Live token synchronization failed. Reload the map to retry.`}
              </div>
            )}
            {newMap || !map ? (
              <NewMapShell />
            ) : (
              <MapCanvas
                map={map}
                fogHidden={fog.renderHidden}
                fogHighlight={fog.highlightedTiles}
                onFogHover={fog.canManage ? fog.hoverMap : undefined}
                getFogGroupAt={fog.canManage ? fog.groupAt : undefined}
                onInspectFog={fog.canManage ? fog.inspect : undefined}
                fogDraft={fog.open ? fog.draft?.tiles : undefined}
                canManageFog={fog.canManage}
                onFogPaint={
                  fog.open && fog.draft && !fog.pending && !gmHelpers.placing
                    ? fog.paint
                    : undefined
                }
                tileTool={gmHelpers.placing ? 'select' : tool}
                activeTile={tileAppearance}
                canPaintTiles={
                  !playMode &&
                  !!canWrite &&
                  !gmHelpers.placing &&
                  loadTiles &&
                  isSuccess &&
                  !isFetching
                }
                onTileStroke={handleTileStroke}
                viewRequest={viewRequest}
                onViewportChange={onViewportChange}
                onZoomChange={setZoom}
                onNavigationStart={handleNavigationStart}
                canEditToken={canEditPlacedToken}
                canRemove={
                  canWrite || (playMode && map.accessRole === 'player')
                }
                canWrite={canEditToken}
                cells={cells}
                disableTokenDrag={disableTokenDrag}
                dragging={dragHover.activeDragData !== null}
                dimTiles={!showTiles}
                focusRequest={focusRequest}
                notesByPosition={notesByPosition}
                gmHelperNotes={gmHelpers.notes}
                showGmHelperNotes={showHelperNotes}
                onOpenGmHelper={gmHelpers.open}
                onPlaceGmHelper={
                  canWrite && gmHelpers.placing ? gmHelpers.place : undefined
                }
                panMode={!gmHelpers.placing && tool === 'pan'}
                rightClickPans={tool !== 'pan'}
                showGrid={showGrid}
                tileAssetUrls={tileAssetUrls}
                zoom={zoom}
                onEditToken={editToken}
                onPlaceToken={canPlaceToken ? handlePlaceToken : undefined}
                onRemoveToken={requestRemoveToken}
                onRotateToken={rotateToken}
                onSelectCell={selectCell}
                onSelectToken={selectToken}
                onSetBounds={
                  !playMode &&
                  canWrite &&
                  !gmHelpers.placing &&
                  tool === 'select'
                    ? handleSetBounds
                    : undefined
                }
                onViewToken={viewToken}
                selectedCell={selectedCell}
                selectedTokenId={selectedTokenId}
                sessionToolbar={sessionToolbar}
                tokens={tokens}
              />
            )}
            {loadTiles && map && viewportRange && (isPending || isError) && (
              <div
                role={isError ? 'alert' : 'status'}
                className='absolute bottom-40 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-slate-600 bg-slate-950/95 px-3 py-2 text-sm'>
                {isError
                  ? t`Tiles could not be loaded. This area may contain content.`
                  : t`Loading tiles…`}
                {isError && (
                  <Button
                    variant='outline'
                    className='min-h-11'
                    onClick={async () => {
                      await refetch();
                    }}>{t`Retry`}</Button>
                )}
              </div>
            )}
            {canWrite && gmHelpers.error && (
              <div
                role='alert'
                className='absolute bottom-40 left-3 z-40 flex max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-md border border-rose-400/60 bg-rose-950/95 p-3 text-sm text-rose-100'>
                {t`GM notes could not be loaded.`}
                <Button
                  variant='outline'
                  onClick={() => gmHelpers.retry()}>{t`Retry`}</Button>
              </div>
            )}
            {canWrite && gmHelpers.placing && (
              <div
                role='status'
                className='absolute top-24 left-1/2 z-40 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-md border border-folio-rule bg-folio-paper px-3 py-2 text-sm text-folio-ink shadow-lg'>
                <span>
                  {gmHelpers.movingName
                    ? t`Choose a cell to move ${gmHelpers.movingName}`
                    : t`Choose a cell to place a GM note`}
                </span>
                <Button
                  disabled={gmHelpers.pending}
                  size='sm'
                  variant='ghost'
                  onClick={gmHelpers.cancel}>{t`Cancel`}</Button>
              </div>
            )}
            {pendingTokenTemplateId && (
              <div className='absolute top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-sky-500 bg-slate-950 px-3 py-1 text-sm'>
                {t`Choose a cell to place the token`}
                <Button
                  variant='ghost'
                  className='min-h-11'
                  onClick={() =>
                    setPendingTokenTemplateId(null)
                  }>{t`Cancel`}</Button>
              </div>
            )}
            {!playMode && tool === 'brush' && !activeTile && canWrite && (
              <div className='absolute top-16 left-1/2 z-40 -translate-x-1/2 rounded-lg border border-slate-600 bg-slate-950/95 px-3 py-2 text-sm'>
                {t`Select a tile from the library to paint`}
              </div>
            )}
          </main>

          {map?.accessRole !== 'player' && (
            <DraggablesSidebar {...tileLibraryProps} playMode={playMode} />
          )}
        </div>
        <DragOverlay
          modifiers={[
            ({ activatorEvent, activeNodeRect, transform }) => {
              const point = activatorEvent && getClientPoint(activatorEvent);
              if (!point || !activeNodeRect) return transform;
              // Keep the pointer on the center of the preview's top-left
              // cell, which is the cell the token footprint anchors to.
              const halfCell = MAP_CELL_SIZE * zoom * 0.4;
              return {
                ...transform,
                x: transform.x + point.x - activeNodeRect.left - halfCell,
                y: transform.y + point.y - activeNodeRect.top - halfCell,
              };
            },
          ]}>
          <MapDragPreview
            cellSize={MAP_CELL_SIZE * zoom}
            canceling={dragHover.cancelingTemplateDrop}
            dragData={dragHover.activeDragData}
          />
        </DragOverlay>
      </DndContext>

      <EditorToolbar
        canManageHelpers={canWrite}
        showHelperNotes={showHelperNotes}
        onToggleShowHelperNotes={() => setShowHelperNotes((shown) => !shown)}
        placingHelper={gmHelpers.placing}
        onToggleHelper={() => {
          setPendingTokenTemplateId(null);
          setTool('select');
          setShowHelperNotes(true);
          gmHelpers.toggle();
        }}
        canManageFog={fog.canManage}
        fogOpen={fog.open}
        fogDisabled={fog.pending}
        onToggleFog={fog.toggle}
        playMode={playMode}
        showMapShare={!playMode}
        canEditTiles={!!canWrite && loadTiles}
        showTileToggle={!playMode || canWrite}
        tileToggleDisabled={changingTileVisibility}
        canRedo={canRedo}
        canUndo={canUndo}
        mapId={map?.id}
        onRedo={redo}
        onResetZoom={resetZoom}
        onFit={() => setViewRequest({ nonce: Date.now(), kind: 'fit' })}
        onOrigin={() => setViewRequest({ nonce: Date.now(), kind: 'origin' })}
        onToolChange={changeTool}
        onToggleGrid={() => setShowGrid((value) => !value)}
        onToggleShowTiles={() =>
          playMode
            ? onSessionTileVisibilityChange?.(!showTiles)
            : setShowTiles((value) => !value)
        }
        onUndo={undo}
        onZoomIn={zoomIn}
        onZoomOut={zoomOut}
        showGrid={showGrid}
        showTiles={showTiles}
        tool={tool}
        zoom={zoom}
      />

      {map && editingToken && (
        <TokenInstanceEditor
          canManageVisibility={canWrite}
          key={editingToken.id}
          onClose={closeTokenEditor}
          onSave={updateToken}
          token={editingToken}
        />
      )}

      {map && viewingToken && (
        <TokenCharacterSheet
          key={viewingToken.id}
          onClose={closeTokenViewer}
          token={viewingToken}
          setEdit={canEditPlacedToken(viewingToken) ? editToken : undefined}
        />
      )}
      <TokenRemoveConfirmationDialog
        deletingToken={deletingToken}
        setDeleteTokenId={setDeleteTokenId}
        removeToken={removeToken}
      />
      {map && gmHelpers.dialog && canWrite && (
        <GmHelperNoteDialog
          key={
            gmHelpers.dialog.note?.id ??
            `${gmHelpers.dialog.position?.x}:${gmHelpers.dialog.position?.y}`
          }
          mapId={map.id}
          sessionId={sessionId}
          canPresent={!!sessionId && sessionCurrentMapId === map.id}
          note={gmHelpers.dialog.note}
          initialPosition={gmHelpers.dialog.position}
          onClose={gmHelpers.close}
          onSaved={gmHelpers.open}
          onMove={(note) => {
            setTool('select');
            setPendingTokenTemplateId(null);
            gmHelpers.move(note);
          }}
        />
      )}
      {playMode && sessionId && map && (
        <GmSessionPresentation
          mapId={map.id}
          sessionId={sessionId}
          canManage={canWrite}
        />
      )}
    </div>
  );
}
