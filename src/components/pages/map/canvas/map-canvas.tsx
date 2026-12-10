import { useLingui } from '@lingui/react/macro';

import { cn } from '@/utils';
import {
  MAP_CELL_SIZE,
  MAX_CELL_COORDINATE,
  getVisibleCells,
} from '@/utils/map-grid';

import { MapTokenSelectionToolbar } from '../tokens/map-token-selection-toolbar';
import { MapCanvasScene } from './map-canvas-scene';
import type { MapCanvasProps } from './map-canvas-types';
import { useMapCanvas } from './use-map-canvas';

export function MapCanvas(props: MapCanvasProps) {
  const {
    map,
    fogHidden,
    fogHighlight,
    onFogHover,
    getFogGroupAt,
    onInspectFog,
    fogDraft,
    canManageFog,
    canEditToken,
    canRemove,
    moveOnly = false,
    canWrite,
    tileTool,
    activeTile,
    dimTiles,
    disableTokenDrag,
    focusRequest,
    notesByPosition,
    onOpenGmHelper,
    onPlaceGmHelper,
    panMode,
    rightClickPans,
    showGrid,
    tileAssetUrls,
    onEditToken,
    onSetBounds,
    onPlaceToken,
    onRotateToken,
    onSelectCell,
    onSelectToken,
    onRemoveToken,
    onViewToken,
    selectedCell,
    selectedTokenId,
    selectedTokenIds,
    sessionToolbar,
  } = props;
  const { t } = useLingui();
  const {
    selectionBounds,
    fogTool,
    hover,
    setHover,
    strokePreview,
    suppressClick,
    moveCamera,
    navigating,
    sceneRef,
    size,
    spacePan,
    stateRef,
    viewport,
    viewportRef,
    renderBounds,
    cellByPosition,
    tokensByPosition,
    gmHelperNotesByPosition,
    occupied,
    selectedToken,
    canEditSelected,
    cellAt,
    selectPosition,
    startAreaDrag,
    onAreaPointerMove,
    onAreaPointerUp,
    onAreaPointerCancel,
    pointerDown,
    pointerMove,
    pointerUp,
    pointerCancel,
    handleRotationCancelChange,
    area,
    background,
  } = useMapCanvas(props);
  return (
    <>
      <div
        ref={viewportRef}
        tabIndex={0}
        role='region'
        aria-label={t`Map canvas. Arrow keys select a cell; Enter activates it. Space or two fingers pan.`}
        className={cn(
          'absolute inset-0 touch-none overflow-hidden bg-workspace outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          (panMode || spacePan) && 'cursor-grab',
          navigating && 'cursor-grabbing',
          fogTool && !panMode && !spacePan && !navigating && 'cursor-crosshair'
        )}
        data-map-viewport='true'
        onPointerDownCapture={pointerDown}
        onPointerMoveCapture={pointerMove}
        onPointerUpCapture={pointerUp}
        onPointerCancelCapture={pointerCancel}
        onPointerLeave={() => {
          setHover(null);
          onFogHover?.(null);
        }}
        onDoubleClickCapture={(event) => {
          if (
            !canManageFog ||
            tileTool !== 'select' ||
            navigating ||
            spacePan ||
            suppressClick.current
          )
            return;
          // Ignore portaled token menus, which also bubble through this region.
          if (
            !(event.target instanceof Node) ||
            !event.currentTarget.contains(event.target)
          )
            return;
          const groupId = getFogGroupAt?.(
            cellAt({ x: event.clientX, y: event.clientY })
          );
          if (!groupId) return;
          event.preventDefault();
          event.stopPropagation();
          onSelectCell(null);
          onInspectFog?.(groupId);
        }}
        onClickCapture={(event) => {
          if (
            onPlaceGmHelper &&
            event.detail > 0 &&
            !suppressClick.current &&
            !spacePan
          ) {
            if (
              !(event.target instanceof Node) ||
              !event.currentTarget.contains(event.target)
            )
              return;
            event.preventDefault();
            event.stopPropagation();
            onPlaceGmHelper(cellAt({ x: event.clientX, y: event.clientY }));
            return;
          }
          if (
            !spacePan &&
            event.target instanceof Element &&
            event.target.closest('[data-gm-helper]')
          )
            return;
          if (suppressClick.current || panMode || spacePan || fogTool) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget)
            selectPosition(cellAt({ x: event.clientX, y: event.clientY }));
        }}
        onContextMenu={(event) => {
          if (rightClickPans) event.preventDefault();
        }}
        onKeyDown={(event) => {
          const target = event.target;
          const isGridTarget =
            target === event.currentTarget ||
            (target instanceof Element && target.hasAttribute('data-map-cell'));
          if (!isGridTarget) return;
          const point = selectedCell ?? { x: 0, y: 0 };
          const delta = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }[event.key];
          if (delta) {
            event.preventDefault();
            const next = {
              x: Math.max(
                -MAX_CELL_COORDINATE,
                Math.min(MAX_CELL_COORDINATE, point.x + delta[0]!)
              ),
              y: Math.max(
                -MAX_CELL_COORDINATE,
                Math.min(MAX_CELL_COORDINATE, point.y + delta[1]!)
              ),
            };
            onSelectCell(
              cellByPosition.get(`${next.x}:${next.y}`) ?? {
                ...next,
                key: `${next.x}:${next.y}`,
                layer: '',
                label: '',
                category: '',
                color: '',
              }
            );
            viewportRef.current
              ?.querySelector<HTMLElement>(
                `[data-map-x="${next.x}"][data-map-y="${next.y}"]`
              )
              ?.focus();
            const live = stateRef.current;
            const visible = getVisibleCells(
              live.camera,
              viewport.width,
              viewport.height,
              live.zoom
            );
            if (
              next.x < visible.minX ||
              next.x >= visible.maxX ||
              next.y < visible.minY ||
              next.y >= visible.maxY
            )
              moveCamera({
                x:
                  viewport.width / 2 -
                  (next.x + 0.5) * MAP_CELL_SIZE * live.zoom,
                y:
                  viewport.height / 2 -
                  (next.y + 0.5) * MAP_CELL_SIZE * live.zoom,
              });
          } else if (
            event.key === 'Enter' &&
            (target === event.currentTarget || fogTool)
          ) {
            event.stopPropagation();
            event.preventDefault();
            selectPosition(point);
          }
        }}>
        <MapCanvasScene
          selectionBounds={selectionBounds}
          movementPreview={props.movementPreview}
          activeTile={activeTile}
          fogHidden={fogHidden}
          fogHighlight={fogHighlight}
          fogDraft={fogDraft}
          canManageFog={canManageFog}
          area={area}
          background={background}
          canEditToken={canEditToken}
          moveOnly={moveOnly}
          canWrite={canWrite}
          cellByPosition={cellByPosition}
          disableTokenDrag={disableTokenDrag}
          dimTiles={dimTiles}
          focusRequest={focusRequest}
          handleRotationCancelChange={handleRotationCancelChange}
          hover={hover}
          map={map}
          navigating={navigating}
          notesByPosition={notesByPosition}
          gmHelperNotesByPosition={gmHelperNotesByPosition}
          onOpenGmHelper={onOpenGmHelper}
          onPlaceGmHelper={onPlaceGmHelper}
          occupied={occupied}
          onAreaPointerCancel={onAreaPointerCancel}
          onAreaPointerMove={onAreaPointerMove}
          onAreaPointerUp={onAreaPointerUp}
          onPlaceToken={onPlaceToken}
          onRotateToken={onRotateToken}
          onSelectCell={onSelectCell}
          onSelectToken={onSelectToken}
          onSetBounds={onSetBounds}
          onStartAreaDrag={startAreaDrag}
          onViewToken={onViewToken}
          renderBounds={renderBounds}
          sceneRef={sceneRef}
          selectedCell={selectedCell}
          selectedTokenId={selectedTokenId}
          selectedTokenIds={selectedTokenIds}
          showGrid={showGrid}
          size={size}
          spacePan={spacePan}
          strokePreview={strokePreview}
          tileAssetUrls={tileAssetUrls}
          tileTool={tileTool}
          tileRotation={props.tileRotation}
          tokensByPosition={tokensByPosition}
        />
      </div>
      {selectedToken && !fogTool && (
        <MapTokenSelectionToolbar
          canEditSelected={!!canEditSelected}
          canEditToken={canEditToken}
          canRemove={canRemove}
          moveOnly={moveOnly}
          canWrite={canWrite}
          onEditToken={onEditToken}
          onRemoveToken={onRemoveToken}
          onRotateToken={onRotateToken}
          onSelectCell={onSelectCell}
          onSelectToken={onSelectToken}
          onViewToken={onViewToken}
          selectedToken={selectedToken}
          selectedTokenId={selectedTokenId}
          selectedTokenIds={selectedTokenIds}
          sessionToolbar={sessionToolbar}
          stackTokens={
            tokensByPosition.get(
              `${selectedToken.posX}:${selectedToken.posY}`
            ) ?? []
          }
        />
      )}
      {hover && (
        <div className='pointer-events-none absolute bottom-24 left-3 rounded bg-popover px-2 py-1 text-xs text-muted-foreground'>
          {`${hover.x}, ${hover.y}`}
        </div>
      )}
    </>
  );
}

export type { MapFocusRequest, MapViewRequest } from './map-canvas-types';
