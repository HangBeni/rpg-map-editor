import { DndContext, DragOverlay } from '@dnd-kit/core';
import { useLingui } from '@lingui/react/macro';
import { useRouteContext } from '@tanstack/react-router';

import { Button } from '@/components/ui/button';
import { isMapPlacementWithinBounds } from '@/utils/map-bounds';
import { getClientPoint } from '@/utils/map-dnd';
import { MAP_CELL_SIZE } from '@/utils/map-grid';
import { nextTileRotation } from '@/utils/tile-rotation';

import { BillOfMaterialsDialog } from './bom/dialog';
import { MapCanvas } from './canvas/map-canvas';
import { MapDragPreview } from './canvas/map-drag-preview';
import { DraggablesSidebar } from './editor/draggables-library';
import { EditorToolbar } from './editor/editor-footer';
import { EditorTopbar } from './editor/editor-topbar';
import { useMapEditor, type MapEditorProps } from './editor/use-map-editor';
import { FogPanel } from './fog/fog-panel';
import { GmHelperNoteDialog } from './notes/gm-helper-note-dialog';
import { UserSideBar } from './notes/user-side-bar';
import { GmSessionPresentation } from './session/gm-session-presentation';
import { MapBoundsDialog } from './shared/map-bounds-dialog';
import { TokenCharacterSheet } from './tokens/token-character-sheet';
import { TokenInstanceEditor } from './tokens/token-instance-editor';
import { TokenRemoveConfirmationDialog } from './tokens/token-remove-confirmation-dialog';

export default function MapEditor(props: MapEditorProps) {
  const {
    map,
    playMode = false,
    sessionId,
    sessionControls,
    sessionToolbar,
    sessionExpiresAt,
    sessionCurrentMapId,
    changingTileVisibility = false,
    onSessionTileVisibilityChange,
  } = props;
  const { t } = useLingui();
  const { auth } = useRouteContext({ from: '/_protected' });
  const {
    boundsErrorOpen,
    closeBoundsError,
    handleBoundsError,
    buildPlanOpen,
    setBuildPlanOpen,
    canWrite,
    canPlaceToken,
    canEditToken,
    gmHelpers,
    canEditPlacedToken,
    showGrid,
    setShowGrid,
    showHelperNotes,
    setShowHelperNotes,
    setShowTiles,
    showTiles,
    loadTiles,
    zoom,
    setZoom,
    viewRequest,
    fit,
    viewportRange,
    onViewportChange,
    isPending,
    isError,
    isSuccess,
    refetch,
    isFetching,
    tool,
    setTool,
    changeTool,
    selectToolbarTool,
    fog,
    activeTile,
    disableTokenDrag,
    zoomIn,
    zoomOut,
    resetZoom,
    pendingTokenTemplateId,
    setPendingTokenTemplateId,
    handleDragStart,
    dragHover,
    sensors,
    isTokenDataError,
    isTokenDataLoading,
    tokens,
    notesByPosition,
    focusRequest,
    focusAt,
    canRedo,
    canUndo,
    closeTokenEditor,
    closeTokenViewer,
    editToken,
    redo,
    removeToken,
    rotateToken,
    selectCell,
    selectedCell,
    selectedTokenId,
    selectedTokenIds,
    selectTokens,
    selectToken,
    undo,
    updateToken,
    viewToken,
    cells,
    tileAppearance,
    tileRotation,
    setTileRotation,
    showNavHints,
    setShowNavHints,
    tileAssetUrls,
    handleTileStroke,
    sidebarProps,
    tileLibraryProps,
    editingToken,
    viewingToken,
    setDeleteTokenId,
    deletingToken,
    requestRemoveToken,
    handleDragEnd,
    handlePlaceToken,
    handleNavigationStart,
    handleSetBounds,
  } = useMapEditor(props);
  const preview = dragHover.movementPreview;
  const previewInvalid =
    !!preview &&
    map?.kind === 'play' &&
    dragHover.activeDragData?.kind === 'token-instance' &&
    !isMapPlacementWithinBounds(
      map,
      preview.to.x,
      preview.to.y,
      dragHover.activeDragData.gridSize
    );
  return (
    <div
      data-play-mode={playMode || undefined}
      data-map-workbench={!playMode || undefined}
      className='fixed inset-0 z-50 flex min-h-svh flex-col overflow-hidden bg-background text-foreground'>
      <EditorTopbar
        mapName={map?.name}
        dimensions={map && `${map.width} × ${map.height}`}
        showClone={!playMode && map?.accessRole !== 'owner'}
        mapId={map?.id}
        expiresAt={sessionExpiresAt}
        sessionId={sessionId}
        canWrite={canWrite}
      />

      {map?.accessRole !== 'player' && sessionControls}
      <DndContext
        autoScroll={false}
        id='map-editor-dnd'
        onDragCancel={dragHover.finishDrag}
        onDragEnd={handleDragEnd}
        onDragMove={dragHover.onDragMove}
        onDragStart={handleDragStart}
        sensors={sensors}>
        <div
          className={
            playMode ? 'absolute inset-0' : 'relative flex min-h-0 flex-1'
          }>
          <UserSideBar
            sessionId={sessionId}
            gmHelperNotes={gmHelpers.notes}
            onFocusGmHelper={(note) => {
              gmHelpers.cancel();
              setShowHelperNotes(true);
              sidebarProps.onFocusNote(note);
            }}
            {...sidebarProps}
          />
          <FogPanel
            fog={fog}
            tool={tool}
            setTool={changeTool}
            onFocus={(point) => {
              selectCell(null);
              focusAt(point.x, point.y);
            }}
          />

          <main
            className={
              playMode
                ? 'absolute inset-0 bg-workspace'
                : 'relative min-w-0 flex-1 bg-workspace'
            }>
            {isTokenDataLoading && (
              <div className='absolute inset-0 z-40 grid place-items-center bg-workspace'>
                <div className='animate-pulse text-sm font-medium text-foreground'>
                  {t`Loading live tokens…`}
                </div>
              </div>
            )}
            {isTokenDataError && (
              <div
                className='absolute top-3 right-3 left-3 z-40 rounded-md border border-destructive bg-popover px-3 py-2 text-sm text-destructive shadow-lg'
                role='alert'>
                {t`Live token synchronization failed. Reload the map to retry.`}
              </div>
            )}
            {map && (
              <MapCanvas
                movementPreview={
                  preview ? { ...preview, invalid: previewInvalid } : null
                }
                map={map}
                fogHidden={fog.renderHidden}
                fogHighlight={fog.highlightedTiles}
                onFogHover={fog.canManage ? fog.hoverMap : undefined}
                getFogGroupAt={fog.canManage ? fog.groupAt : undefined}
                onInspectFog={
                  fog.canManage
                    ? (id) => {
                        if (!playMode) tileLibraryProps.onOpenChange(false);
                        fog.inspect(id);
                      }
                    : undefined
                }
                fogDraft={fog.open ? fog.draft?.tiles : undefined}
                canManageFog={fog.canManage}
                onFogPaint={
                  fog.open && fog.draft && !fog.pending && !gmHelpers.placing
                    ? fog.paint
                    : undefined
                }
                tileTool={gmHelpers.placing ? 'select' : tool}
                tileRotation={tileRotation}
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
                selectedTokenIds={selectedTokenIds}
                onSelectTokens={selectTokens}
                placingToken={!!pendingTokenTemplateId}
                sessionToolbar={sessionToolbar}
                tokens={tokens}
              />
            )}
            {loadTiles && map && viewportRange && (isPending || isError) && (
              <div
                role={isError ? 'alert' : 'status'}
                className='absolute bottom-40 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-border bg-popover px-3 py-2 text-sm'>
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
                className='absolute bottom-40 left-3 z-40 flex max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-md border border-destructive bg-popover p-3 text-sm text-destructive'>
                {t`GM notes could not be loaded.`}
                <Button
                  variant='outline'
                  onClick={() => gmHelpers.retry()}>{t`Retry`}</Button>
              </div>
            )}
            {canWrite && gmHelpers.placing && (
              <div
                role='status'
                className='editor-placement absolute top-24 left-1/2 z-40 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-md border border-folio-rule bg-folio-paper px-3 py-2 text-sm text-folio-ink shadow-lg'>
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
              <div className='editor-placement absolute top-16 left-1/2 z-40 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-2 rounded-lg border border-primary bg-popover px-3 py-1 text-sm'>
                {t`Choose a cell to place the token`}
                <Button
                  variant='ghost'
                  className='min-h-11'
                  onClick={() =>
                    setPendingTokenTemplateId(null)
                  }>{t`Cancel`}</Button>
              </div>
            )}
            {!playMode &&
              tool === 'brush' &&
              !activeTile &&
              canWrite &&
              !tileLibraryProps.open && (
                <div className='absolute top-3 left-1/2 z-40 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-lg border border-border bg-popover px-3 py-2 text-sm'>
                  {t`Select a tile from the library to paint`}
                </div>
              )}
          </main>

          {map?.accessRole !== 'player' && !auth?.user.isAnonymous && (
            <DraggablesSidebar {...tileLibraryProps} playMode={playMode} />
          )}
        </div>
        <DragOverlay
          dropAnimation={null}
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
            groupTokens={
              dragHover.activeDragData?.kind === 'token-instance' &&
              selectedTokenIds.has(dragHover.activeDragData.tokenId)
                ? tokens.filter((token) => selectedTokenIds.has(token.id))
                : undefined
            }
          />
        </DragOverlay>
      </DndContext>

      {buildPlanOpen && map && canWrite && (
        <BillOfMaterialsDialog
          key={map.id}
          mapId={map.id}
          name={map.name}
          map={map}
          onClose={() => setBuildPlanOpen(false)}
        />
      )}
      <EditorToolbar
        onOpenBuildPlan={canWrite ? () => setBuildPlanOpen(true) : undefined}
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
        onToggleFog={() => {
          if (!playMode && !fog.open) tileLibraryProps.onOpenChange(false);
          fog.toggle();
        }}
        playMode={playMode}
        canEditTiles={!!canWrite && loadTiles}
        showTileToggle={!playMode || canWrite}
        tileToggleDisabled={changingTileVisibility}
        canRedo={canRedo}
        canUndo={canUndo}
        mapId={map?.id}
        onRedo={redo}
        onResetZoom={resetZoom}
        onFit={fit}
        onToolChange={selectToolbarTool}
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
        tileRotation={tileRotation}
        onRotateTile={
          activeTile
            ? () => setTileRotation((r) => nextTileRotation(r))
            : undefined
        }
        showNavHints={showNavHints}
        onToggleNavHints={() => setShowNavHints((v) => !v)}
        zoom={zoom}
      />

      {map && editingToken && (
        <TokenInstanceEditor
          canManageVisibility={canWrite}
          sessionId={sessionId}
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
          handleBoundsError={handleBoundsError}
          onMove={(note) => {
            setTool('select');
            setPendingTokenTemplateId(null);
            gmHelpers.move(note);
          }}
        />
      )}
      <MapBoundsDialog open={boundsErrorOpen} onClose={closeBoundsError} />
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
