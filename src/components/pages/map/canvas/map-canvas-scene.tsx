import {
  memo,
  type CSSProperties,
  type RefObject,
  type PointerEvent,
} from 'react';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type { TileAppearance } from '@/db/schemas/tile-definition/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import type { ParsedCell, EditorTool } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { isTokenVisibleThroughFog } from '@/utils/map-fog';
import type { GridBounds } from '@/utils/map-grid';
import { rotatedFootprint, type TileRotation } from '@/utils/tile-rotation';
import { getTokenGridSize } from '@/utils/token-instance';
import type { TokenMovementPreview } from '@/utils/token-movement';

import { MapFogOverlay } from '../fog/map-fog-overlay';
import { MapTokenMarker } from '../tokens/map-token-marker';
import { MapTokenMovementPath } from '../tokens/map-token-movement-path';
import { type AreaHandle, type MapAreaBounds } from './map-canvas-area';
import {
  EMPTY_GM_HELPERS,
  EMPTY_TOKENS,
  MapCanvasCell,
} from './map-canvas-cell';

function getVisibleTokens(
  tokens: PlacedToken[],
  selectedTokenId: string | null,
  selectedTokenIds?: ReadonlySet<string>
) {
  const tokensBySize = new Map<number, PlacedToken>();
  for (const token of tokens) {
    const size = getTokenGridSize(token.metadata);
    const current = tokensBySize.get(size);
    if (current?.id === selectedTokenId) continue;
    if (
      token.id === selectedTokenId ||
      selectedTokenIds?.has(token.id) ||
      !current ||
      !selectedTokenIds?.has(current.id)
    )
      tokensBySize.set(size, token);
  }
  return [...tokensBySize.values()];
}

function getFrontIndicatorStyle(rotation: number): CSSProperties {
  const h = 6;
  const half = 5;
  const color = '#7dd3fc';
  const base: CSSProperties = { width: 0, height: 0 };
  switch (rotation) {
    case 0:
      return {
        ...base,
        left: '50%',
        top: -h,
        marginLeft: -half,
        borderLeft: `${half}px solid transparent`,
        borderRight: `${half}px solid transparent`,
        borderBottom: `${h}px solid ${color}`,
      };
    case 90:
      return {
        ...base,
        right: -h,
        top: '50%',
        marginTop: -half,
        borderTop: `${half}px solid transparent`,
        borderBottom: `${half}px solid transparent`,
        borderLeft: `${h}px solid ${color}`,
      };
    case 180:
      return {
        ...base,
        left: '50%',
        bottom: -h,
        marginLeft: -half,
        borderLeft: `${half}px solid transparent`,
        borderRight: `${half}px solid transparent`,
        borderTop: `${h}px solid ${color}`,
      };
    default:
      return {
        ...base,
        left: -h,
        top: '50%',
        marginTop: -half,
        borderTop: `${half}px solid transparent`,
        borderBottom: `${half}px solid transparent`,
        borderRight: `${h}px solid ${color}`,
      };
  }
}

interface MapCanvasSceneProps {
  selectionBounds?: GridBounds | null;
  activeTile: TileAppearance | null;
  movementPreview?: TokenMovementPreview | null;
  fogHidden: ReadonlySet<string>;
  fogHighlight?: ReadonlySet<string>;
  fogDraft?: ReadonlySet<string>;
  canManageFog: boolean;
  area: MapAreaBounds;
  background: { x: number; y: number; width: number; height: number };
  canEditToken: (token: PlacedToken) => boolean;
  moveOnly?: boolean;
  canWrite: boolean;
  cellByPosition: ReadonlyMap<string, ParsedCell>;
  disableTokenDrag: boolean;
  dimTiles: boolean;
  focusRequest?: { nonce: number; x: number; y: number } | null;
  handleRotationCancelChange: (cancel: (() => void) | null) => void;
  hover: DragPoint | null;
  map: MapWithChunks;
  navigating: boolean;
  notesByPosition: ReadonlyMap<string, Note[]>;
  gmHelperNotesByPosition: ReadonlyMap<string, GmHelperNote[]>;
  onOpenGmHelper: (note: GmHelperNote) => void;
  onPlaceGmHelper?: (position: DragPoint) => void;
  occupied: ReadonlySet<string>;
  onAreaPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  onAreaPointerMove: (event: PointerEvent<HTMLElement>) => void;
  onAreaPointerUp: (event: PointerEvent<HTMLElement>) => void;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectToken: (tokenId: string, append?: boolean) => void;
  onSetBounds?: (bounds: MapAreaBounds) => void;
  onStartAreaDrag: (
    event: PointerEvent<HTMLElement>,
    handle: AreaHandle
  ) => void;
  onViewToken: (tokenId: string) => void;
  renderBounds: GridBounds;
  sceneRef: RefObject<HTMLDivElement | null>;
  selectedCell: ParsedCell | null;
  selectedTokenId: string | null;
  selectedTokenIds?: ReadonlySet<string>;
  showGrid: boolean;
  size: number;
  spacePan: boolean;
  strokePreview: ReadonlyMap<string, TileAppearance | null>;
  tileAssetUrls?: Record<string, string>;
  tileTool: EditorTool;
  tileRotation?: TileRotation;
  tokensByPosition: ReadonlyMap<string, PlacedToken[]>;
}

const AREA_HANDLE_DEFS: { id: AreaHandle; cursor: string }[] = [
  { id: 'n', cursor: 'ns-resize' },
  { id: 's', cursor: 'ns-resize' },
  { id: 'w', cursor: 'ew-resize' },
  { id: 'e', cursor: 'ew-resize' },
  { id: 'nw', cursor: 'nwse-resize' },
  { id: 'se', cursor: 'nwse-resize' },
  { id: 'ne', cursor: 'nesw-resize' },
  { id: 'sw', cursor: 'nwse-resize' },
];

export function MapCanvasScene({
  selectionBounds,
  activeTile,
  movementPreview,
  fogHidden,
  fogHighlight,
  fogDraft,
  canManageFog,
  area,
  background,
  canEditToken,
  moveOnly = false,
  canWrite,
  cellByPosition,
  disableTokenDrag,
  dimTiles,
  focusRequest,
  handleRotationCancelChange,
  hover,
  map,
  navigating,
  notesByPosition,
  gmHelperNotesByPosition,
  onOpenGmHelper,
  onPlaceGmHelper,
  occupied,
  onAreaPointerCancel,
  onAreaPointerMove,
  onAreaPointerUp,
  onPlaceToken,
  onRotateToken,
  onSelectCell,
  onSelectToken,
  onSetBounds,
  onStartAreaDrag,
  onViewToken,
  renderBounds,
  sceneRef,
  selectedCell,
  selectedTokenId,
  selectedTokenIds,
  showGrid,
  size,
  spacePan,
  strokePreview,
  tileAssetUrls,
  tileTool,
  tileRotation,
  tokensByPosition,
}: MapCanvasSceneProps) {
  return (
    <div
      ref={sceneRef}
      className='pointer-events-none absolute inset-0 origin-top-left will-change-transform'>
      <div
        className='pointer-events-none absolute border border-dashed border-slate-600/30 bg-slate-800/10'
        style={{
          left: (area.minX - map.chunkSize) * size,
          top: (area.minY - map.chunkSize) * size,
          width: (area.width + map.chunkSize * 2) * size,
          height: (area.height + map.chunkSize * 2) * size,
        }}
      />
      <div
        className='pointer-events-none absolute bg-[#10181f]'
        style={{
          left: area.minX * size,
          top: area.minY * size,
          width: area.width * size,
          height: area.height * size,
        }}
      />
      {map.backgroundUrl && (
        <img
          alt=''
          src={map.backgroundUrl}
          draggable={false}
          className='pointer-events-none absolute max-w-none object-fill select-none'
          style={{
            left: background.x * size,
            top: background.y * size,
            width: background.width * size,
            height: background.height * size,
          }}
        />
      )}
      <div
        className='editor-boundary pointer-events-none absolute border-2 border-slate-400/60'
        style={{
          left: area.minX * size,
          top: area.minY * size,
          width: area.width * size,
          height: area.height * size,
        }}
      />
      {hover &&
        !navigating &&
        tileTool !== 'fog-add' &&
        tileTool !== 'fog-remove' && (
          <div
            className='pointer-events-none absolute z-20 border-2 border-sky-300 bg-sky-300/15 shadow-[inset_0_0_0_1px_#082f49]'
            style={{
              left: hover.x * size,
              top: hover.y * size,
              width:
                size *
                (tileTool === 'brush' && activeTile?.kind === 'texture'
                  ? rotatedFootprint(
                      activeTile.width ?? 1,
                      activeTile.height ?? 1,
                      tileRotation ?? 0
                    ).width
                  : 1),
              height:
                size *
                (tileTool === 'brush' && activeTile?.kind === 'texture'
                  ? rotatedFootprint(
                      activeTile.width ?? 1,
                      activeTile.height ?? 1,
                      tileRotation ?? 0
                    ).height
                  : 1),
            }}>
            {tileTool === 'brush' && activeTile?.kind === 'texture' && (
              <div
                className='pointer-events-none absolute'
                style={getFrontIndicatorStyle(tileRotation ?? 0)}
              />
            )}
          </div>
        )}
      <MapCellLayer
        canManageFog={canManageFog}
        cellByPosition={cellByPosition}
        dimTiles={dimTiles}
        fogHidden={fogHidden}
        focusRequest={focusRequest}
        gmHelperNotesByPosition={gmHelperNotesByPosition}
        notesByPosition={notesByPosition}
        occupied={occupied}
        onOpenGmHelper={onOpenGmHelper}
        onPlaceGmHelper={onPlaceGmHelper}
        onPlaceToken={onPlaceToken}
        onSelectCell={onSelectCell}
        renderBounds={renderBounds}
        selectedCell={selectedCell}
        size={size}
        strokePreview={strokePreview}
        tileAssetUrls={tileAssetUrls}
        tileTool={tileTool}
        tokensByPosition={tokensByPosition}
      />
      <MapTokenLayer
        canManageFog={canManageFog}
        canEditToken={canEditToken}
        canWrite={canWrite}
        fogHidden={fogHidden}
        handleRotationCancelChange={handleRotationCancelChange}
        moveOnly={moveOnly}
        onRotateToken={onRotateToken}
        onSelectToken={onSelectToken}
        onViewToken={onViewToken}
        selectedTokenId={selectedTokenId}
        selectedTokenIds={selectedTokenIds}
        size={size}
        tokensByPosition={tokensByPosition}
        mapId={map.id}
        disableDrag={disableTokenDrag || spacePan || navigating}
      />
      {movementPreview && (
        <MapTokenMovementPath
          preview={movementPreview}
          cellSize={size}
          bounds={renderBounds}
        />
      )}
      {selectionBounds && (
        <div
          className='pointer-events-none absolute z-30 border border-primary bg-primary/15'
          style={{
            left: selectionBounds.minX * size,
            top: selectionBounds.minY * size,
            width: (selectionBounds.maxX - selectionBounds.minX) * size,
            height: (selectionBounds.maxY - selectionBounds.minY) * size,
          }}
        />
      )}
      {showGrid && (
        <div
          className='pointer-events-none absolute z-10'
          style={{
            backgroundImage:
              'linear-gradient(to right, #64748b30 1px, transparent 1px), linear-gradient(to bottom, #64748b30 1px, transparent 1px)',
            backgroundSize: `${size}px ${size}px`,
            left: renderBounds.minX * size,
            top: renderBounds.minY * size,
            width: (renderBounds.maxX - renderBounds.minX) * size,
            height: (renderBounds.maxY - renderBounds.minY) * size,
          }}
        />
      )}
      <MapFogOverlay
        hidden={fogHidden}
        highlight={fogHighlight}
        hover={!navigating && !spacePan && tileTool !== 'pan' ? hover : null}
        tool={tileTool}
        draft={fogDraft}
        canManage={canManageFog}
        bounds={renderBounds}
        size={size}
      />
      {onSetBounds && !navigating
        ? AREA_HANDLE_DEFS.map(({ id, cursor }) => {
            const handleSize = 12;
            const left =
              (id.includes('w')
                ? area.minX
                : id.includes('e')
                  ? area.minX + area.width
                  : area.minX + area.width / 2) *
                size -
              handleSize / 2;
            const top =
              (id.includes('n')
                ? area.minY
                : id.includes('s')
                  ? area.minY + area.height
                  : area.minY + area.height / 2) *
                size -
              handleSize / 2;
            return (
              <div
                key={id}
                data-map-area-handle='true'
                className='pointer-events-auto absolute z-30 rounded-sm border border-slate-500 bg-slate-300/90'
                style={{
                  left,
                  top,
                  width: handleSize,
                  height: handleSize,
                  cursor,
                  touchAction: 'none',
                }}
                onPointerCancel={onAreaPointerCancel}
                onPointerDown={(event) => onStartAreaDrag(event, id)}
                onPointerMove={onAreaPointerMove}
                onPointerUp={onAreaPointerUp}
              />
            );
          })
        : null}
    </div>
  );
}

const MapCellLayer = memo(function MapCellLayer({
  canManageFog,
  cellByPosition,
  dimTiles,
  fogHidden,
  focusRequest,
  gmHelperNotesByPosition,
  notesByPosition,
  occupied,
  onOpenGmHelper,
  onPlaceGmHelper,
  onPlaceToken,
  onSelectCell,
  renderBounds,
  selectedCell,
  size,
  strokePreview,
  tileAssetUrls,
  tileTool,
  tokensByPosition,
}: Pick<
  MapCanvasSceneProps,
  | 'canManageFog'
  | 'cellByPosition'
  | 'dimTiles'
  | 'fogHidden'
  | 'focusRequest'
  | 'gmHelperNotesByPosition'
  | 'notesByPosition'
  | 'occupied'
  | 'onOpenGmHelper'
  | 'onPlaceGmHelper'
  | 'onPlaceToken'
  | 'onSelectCell'
  | 'renderBounds'
  | 'selectedCell'
  | 'size'
  | 'strokePreview'
  | 'tileAssetUrls'
  | 'tileTool'
  | 'tokensByPosition'
>) {
  return (
    <>
      {[...occupied].map((key) => {
        const [x, y] = key.split(':').map(Number);
        const footprint = Math.max(
          1,
          ...(tokensByPosition.get(key) ?? []).map((token) =>
            getTokenGridSize(token.metadata)
          )
        );
        if (
          x === undefined ||
          y === undefined ||
          x + footprint <= renderBounds.minX ||
          x >= renderBounds.maxX ||
          y + footprint <= renderBounds.minY ||
          y >= renderBounds.maxY
        )
          return null;
        const preview = strokePreview.get(key);
        const cell = strokePreview.has(key)
          ? preview
            ? {
                key,
                x,
                y,
                layer: 'terrain',
                label: preview.name,
                category: preview.category,
                color: preview.color,
                assetId:
                  preview.kind === 'texture' ? preview.assetId : undefined,
                region: preview.kind === 'texture' ? preview.region : undefined,
                rotation:
                  preview.kind === 'texture' ? preview.rotation : undefined,
                character:
                  preview.kind === 'character' ? preview.character : undefined,
                value: preview,
              }
            : undefined
          : cellByPosition.get(key);
        return (
          <MapCanvasCell
            key={key}
            blockCellSelection={
              tileTool === 'fog-add' ||
              tileTool === 'fog-remove' ||
              (!canManageFog && fogHidden.has(key))
            }
            cell={cell}
            column={x}
            row={y}
            dimTiles={dimTiles}
            hiddenFog={canManageFog ? undefined : fogHidden}
            highlighted={focusRequest?.x === x && focusRequest?.y === y}
            noteCount={notesByPosition.get(key)?.length ?? 0}
            gmHelperNotes={gmHelperNotesByPosition.get(key) ?? EMPTY_GM_HELPERS}
            onOpenGmHelper={onOpenGmHelper}
            onPlaceGmHelper={onPlaceGmHelper}
            onPlaceToken={onPlaceToken}
            onSelectCell={onSelectCell}
            selected={selectedCell?.x === x && selectedCell?.y === y}
            tileAssetUrls={tileAssetUrls}
            tokens={tokensByPosition.get(key) ?? EMPTY_TOKENS}
            cellSize={size}
          />
        );
      })}
    </>
  );
});

// Keep authorized markers mounted so offscreen moves can finish.

const MapTokenLayer = memo(function MapTokenLayer({
  canManageFog,
  canEditToken,
  canWrite,
  fogHidden,
  handleRotationCancelChange,
  moveOnly,
  onRotateToken,
  onSelectToken,
  onViewToken,
  selectedTokenId,
  selectedTokenIds,
  size,
  tokensByPosition,
  mapId,
  disableDrag,
}: Pick<
  MapCanvasSceneProps,
  | 'canManageFog'
  | 'canEditToken'
  | 'canWrite'
  | 'fogHidden'
  | 'handleRotationCancelChange'
  | 'moveOnly'
  | 'onRotateToken'
  | 'onSelectToken'
  | 'onViewToken'
  | 'selectedTokenId'
  | 'selectedTokenIds'
  | 'size'
  | 'tokensByPosition'
> & { mapId: string; disableDrag: boolean }) {
  return (
    <>
      {[...tokensByPosition.values()].flatMap((tokens) =>
        getVisibleTokens(
          canManageFog
            ? tokens
            : tokens.filter((token) =>
                isTokenVisibleThroughFog(token, fogHidden)
              ),
          selectedTokenId,
          selectedTokenIds
        ).map((token) => (
          <MapTokenMarker
            key={`${mapId}:${token.id}`}
            cellSize={size}
            canEditToken={canEditToken}
            moveOnly={moveOnly}
            canWrite={canWrite}
            disableDrag={disableDrag}
            hiddenFog={canManageFog ? undefined : fogHidden}
            onRotate={(rotation) => onRotateToken(token.id, rotation)}
            onRotationCancelChange={handleRotationCancelChange}
            onSelect={(append) => onSelectToken(token.id, append)}
            onView={() => onViewToken(token.id)}
            selected={
              selectedTokenIds?.has(token.id) ?? selectedTokenId === token.id
            }
            token={token}
          />
        ))
      )}
    </>
  );
});
