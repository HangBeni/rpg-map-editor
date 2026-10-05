import { useLingui } from '@lingui/react/macro';
import { useHotkey } from '@tanstack/react-hotkeys';
import { BookOpen, Pencil, RotateCcw, RotateCw, Trash2, X } from 'lucide-react';
import type { CSSProperties, KeyboardEvent } from 'react';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { PointerEvent } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { Note } from '@/db/schemas/note/validation';
import type {
  TileAppearance,
  TileStrokeChange,
} from '@/db/schemas/tile-definition/validation';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { cn } from '@/utils';
import type { EditorTool, ParsedCell } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import {
  MAP_CELL_SIZE,
  MIN_MAP_ZOOM,
  MAX_MAP_ZOOM,
  MAX_CELL_COORDINATE,
  getVisibleCells,
  getVisibleChunks,
  type GridBounds,
} from '@/utils/map-grid';
import { getTileTextColor } from '@/utils/tile-data';
import { getPlacedTokenName } from '@/utils/token-instance';
import { getTokensByPosition, getTokenGridSize } from '@/utils/token-instance';

import { MapTokenMarker, MapTokenStackRow } from './map-token-marker';

export interface MapFocusRequest {
  nonce: number;
  x: number;
  y: number;
}

export interface MapAreaBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

type AreaHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const AREA_HANDLE_DEFS: { id: AreaHandle; cursor: string }[] = [
  { id: 'n', cursor: 'ns-resize' },
  { id: 's', cursor: 'ns-resize' },
  { id: 'w', cursor: 'ew-resize' },
  { id: 'e', cursor: 'ew-resize' },
  { id: 'nw', cursor: 'nwse-resize' },
  { id: 'se', cursor: 'nwse-resize' },
  { id: 'ne', cursor: 'nesw-resize' },
  { id: 'sw', cursor: 'nesw-resize' },
];

function computeAreaDrag(
  start: MapAreaBounds,
  handle: AreaHandle,
  dx: number,
  dy: number
): MapAreaBounds {
  const clamp = (value: number, lo: number, hi: number) =>
    Math.max(lo, Math.min(hi, value));
  let { minX, minY, width, height } = start;
  if (handle.includes('e'))
    width = clamp(start.width + dx, 1, MAX_CELL_COORDINATE - start.minX + 1);
  if (handle.includes('w')) {
    width = clamp(start.width - dx, 1, start.minX + MAX_CELL_COORDINATE + 1);
    minX = start.minX + (start.width - width);
  }
  if (handle.includes('s'))
    height = clamp(start.height + dy, 1, MAX_CELL_COORDINATE - start.minY + 1);
  if (handle.includes('n')) {
    height = clamp(start.height - dy, 1, start.minY + MAX_CELL_COORDINATE + 1);
    minY = start.minY + (start.height - height);
  }
  return { minX, minY, width, height };
}

function getVisibleTokens(
  tokens: PlacedToken[],
  selectedTokenId: string | null
) {
  const tokensBySize = new Map<number, PlacedToken>();
  for (const token of tokens) {
    const size = getTokenGridSize(token.metadata);
    if (tokensBySize.get(size)?.id !== selectedTokenId)
      tokensBySize.set(size, token);
  }
  return [...tokensBySize.values()];
}

function MapTokenStackPopover({
  canEditToken,
  canRemove,
  canWrite,
  onRemoveToken,
  onSelectToken,
  onViewToken,
  selectedTokenId,
  tokens,
}: {
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  canWrite: boolean;
  onRemoveToken: (tokenId: string) => void;
  onSelectToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  selectedTokenId: string | null;
  tokens: PlacedToken[];
}) {
  const { t } = useLingui();
  const stackHeight = Math.min(tokens.length * 45, 240);

  if (tokens.length <= 1) return null;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          aria-label={t`${tokens.length} tokens on this cell`}
          className='size-9 border-slate-600 text-sm'
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          title={t`${tokens.length} tokens on this cell`}
          type='button'
          variant='outline'>
          +{tokens.length}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='center'
        className='w-72 p-1'
        collisionPadding={12}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        side='right'
        sideOffset={8}>
        <div className='flex h-8 items-center justify-between border-b border-zinc-800/80 px-2 text-[10px] font-semibold text-zinc-400 uppercase'>
          <span>{t`Tokens`}</span>
          <span>{tokens.length}</span>
        </div>
        <ScrollArea className='w-full' style={{ height: stackHeight }}>
          <div className='py-1'>
            {tokens.map((token) => (
              <MapTokenStackRow
                canEditToken={canEditToken}
                canRemove={canRemove}
                canWrite={canWrite}
                key={token.id}
                onRemove={() => onRemoveToken(token.id)}
                onSelect={() => onSelectToken(token.id)}
                onView={() => onViewToken(token.id)}
                selected={selectedTokenId === token.id}
                token={token}
              />
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}

const EMPTY_TOKENS: PlacedToken[] = [];
const MAX_STROKE_CELLS = 512;

const MapCanvasCell = memo(function MapCanvasCell({
  canEditToken,
  canWrite,
  cell,
  column,
  disableTokenDrag,
  dimTiles,
  highlighted,
  noteCount,
  onPlaceToken,
  onRotateToken,
  onRotationCancelChange,
  onSelectCell,
  onSelectToken,
  onViewToken,
  row,
  selected,
  selectedTokenId,
  tileAssetUrls,
  cellSize,
  tokens,
}: {
  canEditToken: (token: PlacedToken) => boolean;
  canWrite: boolean;
  cell: ParsedCell | undefined;
  column: number;
  disableTokenDrag: boolean;
  dimTiles: boolean;
  highlighted: boolean;
  noteCount: number;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onRotationCancelChange: (cancel: (() => void) | null) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  row: number;
  selected: boolean;
  selectedTokenId: string | null;
  tileAssetUrls?: Record<string, string>;
  cellSize: number;
  tokens: PlacedToken[];
}) {
  const selectCell = () => {
    if (onPlaceToken?.({ x: column, y: row })) return;
    onSelectCell(
      cell ?? {
        key: `${column}:${row}`,
        x: column,
        y: row,
        layer: '',
        label: '',
        category: '',
        color: '',
      }
    );
  };
  const visibleTokens = getVisibleTokens(tokens, selectedTokenId);
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.target !== event.currentTarget ||
      (event.key !== 'Enter' && event.key !== ' ')
    )
      return;
    event.preventDefault();
    selectCell();
  };

  return (
    <div
      aria-label={`${column}, ${row}`}
      className={cn(
        'pointer-events-auto absolute transition-colors hover:bg-zinc-800/30',
        'data-[drop-hover=true]:bg-sky-950/40 data-[drop-hover=true]:outline-1 data-[drop-hover=true]:outline-sky-400',
        selected && 'outline-2 outline-emerald-500',
        highlighted && 'bg-amber-400/15 ring-2 ring-amber-400'
      )}
      data-map-cell='true'
      data-map-x={column}
      data-map-y={row}
      onClick={selectCell}
      onKeyDown={handleKeyDown}
      style={
        {
          left: column * cellSize,
          top: row * cellSize,
          width: cellSize,
          height: cellSize,
          '--map-token-size': `${cellSize * 0.8}px`,
          '--map-token-font': `${Math.max(10, cellSize * 0.3)}px`,
        } as CSSProperties
      }
      tabIndex={selected ? 0 : -1}>
      {cell?.assetId && tileAssetUrls?.[cell.assetId] ? (
        <div className='pointer-events-none absolute inset-0 z-0 overflow-hidden'>
          <img
            alt=''
            src={tileAssetUrls[cell.assetId]}
            className='pointer-events-none absolute max-w-none object-fill'
            style={{
              opacity: dimTiles ? 0.3 : 1,
              width: `${(cell.region?.width ?? 1) * 100}%`,
              height: `${(cell.region?.height ?? 1) * 100}%`,
              left: `${-(cell.region?.x ?? 0) * 100}%`,
              top: `${-(cell.region?.y ?? 0) * 100}%`,
              objectFit: cell.region ? 'fill' : 'cover',
            }}
          />
        </div>
      ) : cell?.character ? (
        <span
          className='pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden p-1 text-center font-bold'
          style={{
            backgroundColor: cell.color,
            color: getTileTextColor(cell.color),
            fontSize: Math.max(6, cellSize * 0.55),
            opacity: dimTiles ? 0.3 : 1,
          }}>
          {cell.character}
        </span>
      ) : cell?.label && visibleTokens.length === 0 ? (
        <span
          className='pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden p-1 text-center text-xs'
          style={{ color: cell.color, opacity: dimTiles ? 0.3 : 1 }}>
          {cell.label}
        </span>
      ) : null}
      {visibleTokens.map((visibleToken) => (
        <MapTokenMarker
          cellSize={cellSize}
          canEditToken={canEditToken}
          canWrite={canWrite}
          disableDrag={disableTokenDrag}
          key={visibleToken.id}
          onRotate={(rotation) => onRotateToken(visibleToken.id, rotation)}
          onRotationCancelChange={onRotationCancelChange}
          onSelect={() => onSelectToken(visibleToken.id)}
          onView={() => onViewToken(visibleToken.id)}
          selected={selectedTokenId === visibleToken.id}
          token={visibleToken}
        />
      ))}
      {noteCount > 0 ? (
        <span
          className={cn(
            'pointer-events-none absolute top-1 right-1 z-30 rounded-full bg-amber-400/90 text-amber-950 shadow-sm',
            noteCount === 1
              ? 'h-2 w-2'
              : 'flex h-3.5 min-w-3.5 items-center justify-center px-1 text-[9px] font-bold'
          )}>
          {noteCount > 1 ? noteCount : null}
        </span>
      ) : null}
      {tokens.length > 1 ? (
        <span className='pointer-events-none absolute right-0 bottom-0 z-10 rounded bg-slate-950 px-0.5 text-[9px] text-amber-200'>
          {tokens.length}
        </span>
      ) : null}
    </div>
  );
});

export interface MapViewRequest {
  nonce: number;
  kind: 'fit' | 'origin';
}

interface MapCanvasProps {
  map: MapWithChunks;
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  canWrite: boolean;
  cells: ParsedCell[];
  tileTool: EditorTool;
  activeTile: TileAppearance | null;
  canPaintTiles: boolean;
  dimTiles: boolean;
  onTileStroke: (changes: TileStrokeChange[]) => Promise<void>;
  disableTokenDrag: boolean;
  dragging: boolean;
  focusRequest?: MapFocusRequest | null;
  viewRequest?: MapViewRequest | null;
  notesByPosition: ReadonlyMap<string, Note[]>;
  panMode: boolean;
  rightClickPans: boolean;
  showGrid: boolean;
  tileAssetUrls?: Record<string, string>;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onViewportChange: (range: GridBounds) => void;
  onNavigationStart: () => void;
  onEditToken: (tokenId: string) => void;
  onSetBounds?: (bounds: MapAreaBounds) => void;
  onPlaceToken?: (position: DragPoint) => boolean;
  onRotateToken: (tokenId: string, rotation: number) => void;
  onSelectCell: (cell: ParsedCell | null) => void;
  onSelectToken: (tokenId: string) => void;
  onRemoveToken: (tokenId: string) => void;
  onViewToken: (tokenId: string) => void;
  selectedCell: ParsedCell | null;
  selectedTokenId: string | null;
  tokens: PlacedToken[];
  sessionToolbar?: 'open' | 'closed';
}

export function MapCanvas({
  map,
  canEditToken,
  canRemove,
  canWrite,
  cells,
  tileTool,
  activeTile,
  canPaintTiles,
  dimTiles,
  onTileStroke,
  disableTokenDrag,
  dragging,
  focusRequest,
  viewRequest,
  notesByPosition,
  panMode,
  rightClickPans,
  showGrid,
  tileAssetUrls,
  zoom,
  onZoomChange,
  onViewportChange,
  onNavigationStart,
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
  tokens,
  sessionToolbar,
}: MapCanvasProps) {
  const { t } = useLingui();
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [renderRange, setRenderRange] = useState<GridBounds | null>(null);
  const renderRangeRef = useRef<GridBounds | null>(null);
  const [spacePan, setSpacePan] = useState(false);
  const [navigating, setNavigating] = useState(false);
  const [hover, setHover] = useState<DragPoint | null>(null);
  const [strokePreview, setStrokePreview] = useState(
    new Map<string, TileAppearance | null>()
  );
  const [strokeSaving, setStrokeSaving] = useState(false);
  const tileStroke = useRef<{
    pointerId: number;
    last: DragPoint;
    lastClient: DragPoint;
    changes: Map<string, TileStrokeChange>;
    exceeded: boolean;
  } | null>(null);
  const pointers = useRef(new Map<number, DragPoint>());
  const gesture = useRef<{ center: DragPoint; distance: number } | null>(null);
  const suppressClick = useRef(false);
  const activeRotationCancelRef = useRef<(() => void) | null>(null);
  // Drag-driven active-area override: body moves, handles resize.
  const [areaDraft, setAreaDraft] = useState<MapAreaBounds | null>(null);
  const areaDrag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    handle: AreaHandle;
    start: MapAreaBounds;
    dragging: boolean;
  } | null>(null);
  // The camera moves independently of React's cell and chunk rendering.
  const stateRef = useRef({ camera: { x: 64, y: 64 }, zoom });
  const renderedViewRef = useRef({
    ...viewport,
    zoom,
    chunkSize: map.chunkSize,
  });
  const callbacksRef = useRef({ onZoomChange, onNavigationStart });
  useEffect(() => {
    callbacksRef.current = { onZoomChange, onNavigationStart };
  }, [onZoomChange, onNavigationStart]);
  const size = MAP_CELL_SIZE * zoom;
  const previousZoom = useRef(zoom);
  const cameraFrame = useRef<number | null>(null);
  const wheelIdleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const publishedZoom = useRef(zoom);
  useEffect(
    () => () => {
      if (cameraFrame.current !== null)
        cancelAnimationFrame(cameraFrame.current);
      if (wheelIdleTimer.current !== null) clearTimeout(wheelIdleTimer.current);
    },
    []
  );
  const paintCamera = useCallback(() => {
    const scene = sceneRef.current;
    const viewportElement = viewportRef.current;
    if (!scene || !viewportElement) return;
    const { camera, zoom: liveZoom } = stateRef.current;
    const rendered = renderedViewRef.current;
    // During pinch zoom, scale the existing scene; rebuild cell sizes on release.
    scene.style.transform = `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${liveZoom / rendered.zoom})`;
    viewportElement.dataset.cameraX = String(camera.x);
    viewportElement.dataset.cameraY = String(camera.y);
    viewportElement.dataset.cellSize = String(MAP_CELL_SIZE * liveZoom);
    if (!rendered.width || !rendered.height) return;

    const nextRange = getVisibleChunks(
      getVisibleCells(camera, rendered.width, rendered.height, liveZoom),
      rendered.chunkSize
    );
    const previous = renderRangeRef.current;
    // Consume the existing one-chunk margin before shifting the loaded window.
    // Crossing a visible chunk boundary should remain a transform-only pan.
    const covered =
      previous &&
      nextRange.minX + 1 >= previous.minX &&
      nextRange.minY + 1 >= previous.minY &&
      nextRange.maxX - 1 <= previous.maxX &&
      nextRange.maxY - 1 <= previous.maxY;
    // Release a much larger window after zooming back in.
    const oversized =
      previous &&
      (previous.maxX - previous.minX > 2 * (nextRange.maxX - nextRange.minX) ||
        previous.maxY - previous.minY > 2 * (nextRange.maxY - nextRange.minY));
    if (covered && !oversized) return;
    if (
      !previous ||
      previous.minX !== nextRange.minX ||
      previous.minY !== nextRange.minY ||
      previous.maxX !== nextRange.maxX ||
      previous.maxY !== nextRange.maxY
    ) {
      renderRangeRef.current = nextRange;
      setRenderRange(nextRange);
    }
  }, []);
  const commitZoom = useCallback(() => {
    if (publishedZoom.current !== stateRef.current.zoom) {
      publishedZoom.current = stateRef.current.zoom;
      callbacksRef.current.onZoomChange(stateRef.current.zoom);
    }
  }, []);
  useLayoutEffect(() => {
    renderedViewRef.current = { ...viewport, zoom, chunkSize: map.chunkSize };
    paintCamera();
  }, [viewport, zoom, map.chunkSize, paintCamera]);
  const moveCamera = useCallback(
    (next: DragPoint, nextZoom = stateRef.current.zoom, schedule = false) => {
      const limit = MAX_CELL_COORDINATE * MAP_CELL_SIZE * nextZoom;
      const bounded = {
        x: Math.max(-limit, Math.min(limit, next.x)),
        y: Math.max(-limit, Math.min(limit, next.y)),
      };
      stateRef.current = { camera: bounded, zoom: nextZoom };
      previousZoom.current = nextZoom;
      const publish = () => {
        cameraFrame.current = null;
        paintCamera();
      };
      if (schedule) {
        if (cameraFrame.current === null)
          cameraFrame.current = requestAnimationFrame(publish);
      } else {
        if (cameraFrame.current !== null)
          cancelAnimationFrame(cameraFrame.current);
        publish();
        commitZoom();
      }
    },
    [paintCamera, commitZoom]
  );
  const zoomAt = useCallback(
    (nextZoom: number, anchor: DragPoint, schedule = false) => {
      const state = stateRef.current;
      const value = Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, nextZoom));
      const ratio = value / state.zoom;
      moveCamera(
        {
          x: anchor.x - (anchor.x - state.camera.x) * ratio,
          y: anchor.y - (anchor.y - state.camera.y) * ratio,
        },
        value,
        schedule
      );
    },
    [moveCamera]
  );

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const resize = new ResizeObserver(([entry]) => {
      if (entry)
        setViewport({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
    });
    resize.observe(el);
    return () => resize.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (zoom !== previousZoom.current)
      zoomAt(zoom, { x: viewport.width / 2, y: viewport.height / 2 });
  }, [zoom, viewport.width, viewport.height, zoomAt]);
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (wheelIdleTimer.current === null) {
        activeRotationCancelRef.current?.();
        tileStroke.current = null;
        setStrokePreview(new Map());
        areaDrag.current = null;
        setAreaDraft(null);
        setHover(null);
        setNavigating(true);
        callbacksRef.current.onNavigationStart();
      } else {
        clearTimeout(wheelIdleTimer.current);
      }
      wheelIdleTimer.current = setTimeout(() => {
        wheelIdleTimer.current = null;
        commitZoom();
        if (!gesture.current) setNavigating(false);
      }, 120);
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? renderedViewRef.current.height
            : 1;
      if (event.ctrlKey || event.metaKey) {
        const rect = el.getBoundingClientRect();
        zoomAt(
          stateRef.current.zoom * Math.exp(-event.deltaY * unit * 0.01),
          { x: event.clientX - rect.left, y: event.clientY - rect.top },
          true
        );
      } else {
        const current = stateRef.current.camera;
        moveCamera(
          {
            x:
              current.x - (event.shiftKey ? event.deltaY : event.deltaX) * unit,
            y: current.y - (event.shiftKey ? 0 : event.deltaY) * unit,
          },
          stateRef.current.zoom,
          true
        );
      }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [moveCamera, zoomAt, commitZoom]);
  useEffect(() => {
    const down = (event: globalThis.KeyboardEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          'input, textarea, select, [contenteditable=true], [role=dialog]'
        )
      )
        return;
      if (event.code === 'Space' && target === document.body) {
        event.preventDefault();
        setSpacePan(true);
      }
      if (
        event.code === 'Space' &&
        target instanceof Node &&
        viewportRef.current?.contains(target)
      ) {
        // Space on a focused token/button retains its native activation behavior.
        if (target === viewportRef.current) {
          event.preventDefault();
          setSpacePan(true);
        }
      }
    };
    const up = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Space') setSpacePan(false);
    };
    const blur = () => {
      setSpacePan(false);
      pointers.current.clear();
      gesture.current = null;
      tileStroke.current = null;
      setStrokePreview(new Map());
      areaDrag.current = null;
      setAreaDraft(null);
      setNavigating(false);
      commitZoom();
    };
    const releasePointer = (event: globalThis.PointerEvent) => {
      pointers.current.delete(event.pointerId);
      if (!pointers.current.size) {
        gesture.current = null;
        if (wheelIdleTimer.current === null) setNavigating(false);
        commitZoom();
      }
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [commitZoom]);
  const focusNonce = useRef<number | null>(null);
  useEffect(() => {
    if (
      !focusRequest ||
      focusNonce.current === focusRequest.nonce ||
      !viewport.width
    )
      return;
    focusNonce.current = focusRequest.nonce;
    moveCamera({
      x: viewport.width / 2 - (focusRequest.x + 0.5) * size,
      y: viewport.height / 2 - (focusRequest.y + 0.5) * size,
    });
  }, [focusRequest, viewport, size, moveCamera]);
  const viewNonce = useRef<number | null>(null);
  useEffect(() => {
    if (
      !viewRequest ||
      viewNonce.current === viewRequest.nonce ||
      !viewport.width
    )
      return;
    viewNonce.current = viewRequest.nonce;
    if (viewRequest.kind === 'origin') {
      moveCamera({
        x: viewport.width / 2 - size / 2,
        y: viewport.height / 2 - size / 2,
      });
    } else {
      const nextZoom = Math.max(
        MIN_MAP_ZOOM,
        Math.min(
          MAX_MAP_ZOOM,
          (viewport.width - 128) / (map.width * MAP_CELL_SIZE),
          (viewport.height - 128) / (map.height * MAP_CELL_SIZE)
        )
      );
      moveCamera(
        {
          x:
            viewport.width / 2 -
            (map.minX + map.width / 2) * MAP_CELL_SIZE * nextZoom,
          y:
            viewport.height / 2 -
            (map.minY + map.height / 2) * MAP_CELL_SIZE * nextZoom,
        },
        nextZoom
      );
    }
  }, [viewRequest, viewport, map, size, moveCamera]);

  // Keep the prefetched chunk margin mounted so panning within it is transform-only.
  const renderBounds = {
    minX: Math.max(
      -MAX_CELL_COORDINATE,
      (renderRange?.minX ?? 0) * map.chunkSize
    ),
    minY: Math.max(
      -MAX_CELL_COORDINATE,
      (renderRange?.minY ?? 0) * map.chunkSize
    ),
    maxX: Math.min(
      MAX_CELL_COORDINATE + 1,
      ((renderRange?.maxX ?? -1) + 1) * map.chunkSize
    ),
    maxY: Math.min(
      MAX_CELL_COORDINATE + 1,
      ((renderRange?.maxY ?? -1) + 1) * map.chunkSize
    ),
  };
  useEffect(() => {
    if (renderRange) onViewportChange(renderRange);
  }, [renderRange, onViewportChange]);
  const cellByPosition = useMemo(() => {
    const positions = new Map<string, ParsedCell>();
    for (const cell of cells) {
      const key = `${cell.x}:${cell.y}`;
      if (!positions.has(key) || cell.layer === 'terrain')
        positions.set(key, cell);
    }
    return positions;
  }, [cells]);
  const terrainCellByPosition = useMemo(
    () =>
      new Map(
        cells
          .filter((cell) => cell.layer === 'terrain')
          .map((cell) => [`${cell.x}:${cell.y}`, cell])
      ),
    [cells]
  );
  const tokensByPosition = useMemo(() => getTokensByPosition(tokens), [tokens]);
  const occupied = useMemo(() => {
    const positions = new Set([
      ...cellByPosition.keys(),
      ...tokensByPosition.keys(),
      ...notesByPosition.keys(),
      ...strokePreview.keys(),
    ]);
    if (selectedCell) positions.add(`${selectedCell.x}:${selectedCell.y}`);
    return positions;
  }, [
    cellByPosition,
    tokensByPosition,
    notesByPosition,
    selectedCell,
    strokePreview,
  ]);
  const selectedToken = tokens.find((token) => token.id === selectedTokenId);
  const canEditSelected =
    canWrite && selectedToken && canEditToken(selectedToken);
  const cellAt = (point: DragPoint) => {
    const rect = viewportRef.current!.getBoundingClientRect();
    return {
      x: Math.max(
        -MAX_CELL_COORDINATE,
        Math.min(
          MAX_CELL_COORDINATE,
          Math.floor(
            (point.x - rect.left - stateRef.current.camera.x) /
              (MAP_CELL_SIZE * stateRef.current.zoom)
          )
        )
      ),
      y: Math.max(
        -MAX_CELL_COORDINATE,
        Math.min(
          MAX_CELL_COORDINATE,
          Math.floor(
            (point.y - rect.top - stateRef.current.camera.y) /
              (MAP_CELL_SIZE * stateRef.current.zoom)
          )
        )
      ),
    };
  };
  const addTileStrokeCell = (position: DragPoint) => {
    const stroke = tileStroke.current;
    if (!stroke) return;
    // A complex tile is one atomic stamp, never repeated along the drag path.
    if (
      tileTool === 'brush' &&
      activeTile?.kind === 'texture' &&
      ((activeTile.width ?? 1) > 1 || (activeTile.height ?? 1) > 1)
    ) {
      if (stroke.changes.size) return;
      const width = activeTile.width ?? 1;
      const height = activeTile.height ?? 1;
      if (
        position.x + width - 1 > MAX_CELL_COORDINATE ||
        position.y + height - 1 > MAX_CELL_COORDINATE
      ) {
        stroke.exceeded = true;
        return;
      }
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const key = `${position.x + x}:${position.y + y}`;
          stroke.changes.set(key, {
            x: position.x + x,
            y: position.y + y,
            expected: (terrainCellByPosition.get(key)?.value ??
              null) as TileStrokeChange['expected'],
            next: { ...activeTile, region: { x, y, width, height } },
          });
        }
      }
      return;
    }
    const key = `${position.x}:${position.y}`;
    if (stroke.changes.has(key)) return;
    if (stroke.changes.size >= MAX_STROKE_CELLS) {
      stroke.exceeded = true;
      return;
    }
    const current = terrainCellByPosition.get(key);
    if (tileTool === 'erase' && !current) return;
    const next = tileTool === 'erase' ? null : activeTile;
    if (!next && tileTool !== 'erase') return;
    const change: TileStrokeChange = {
      x: position.x,
      y: position.y,
      expected: (current?.value ?? null) as TileStrokeChange['expected'],
      next,
    };
    stroke.changes.set(key, change);
  };
  const addTileStrokeSegment = (from: DragPoint, to: DragPoint) => {
    if (
      tileTool === 'brush' &&
      activeTile?.kind === 'texture' &&
      ((activeTile.width ?? 1) > 1 || (activeTile.height ?? 1) > 1)
    )
      return;
    const previousSize = tileStroke.current?.changes.size ?? 0;
    let x = from.x;
    let y = from.y;
    const dx = Math.abs(to.x - from.x);
    const sx = from.x < to.x ? 1 : -1;
    const dy = -Math.abs(to.y - from.y);
    const sy = from.y < to.y ? 1 : -1;
    let error = dx + dy;
    while (true) {
      addTileStrokeCell({ x, y });
      if (x === to.x && y === to.y) break;
      const twiceError = 2 * error;
      if (twiceError >= dy) {
        error += dy;
        x += sx;
      }
      if (twiceError <= dx) {
        error += dx;
        y += sy;
      }
    }
    if (tileStroke.current && tileStroke.current.changes.size > previousSize) {
      setStrokePreview(
        new Map(
          [...tileStroke.current.changes].map(([key, change]) => [
            key,
            change.next as TileAppearance | null,
          ])
        )
      );
    }
  };
  const startTileStroke = (event: PointerEvent<HTMLDivElement>) => {
    if (
      !canPaintTiles ||
      strokeSaving ||
      (tileTool !== 'brush' && tileTool !== 'erase') ||
      (tileTool === 'brush' && !activeTile) ||
      !!tileStroke.current ||
      pointers.current.size > 0 ||
      event.button !== 0 ||
      panMode ||
      spacePan ||
      wheelIdleTimer.current !== null ||
      (event.target instanceof Element &&
        event.target.closest('[data-token-type], [data-map-area-handle]'))
    )
      return false;
    const position = cellAt({ x: event.clientX, y: event.clientY });
    tileStroke.current = {
      pointerId: event.pointerId,
      last: position,
      lastClient: { x: event.clientX, y: event.clientY },
      changes: new Map(),
      exceeded: false,
    };
    addTileStrokeCell(position);
    if (tileStroke.current.changes.size)
      setStrokePreview(
        new Map(
          [...tileStroke.current.changes].map(([key, change]) => [
            key,
            change.next as TileAppearance | null,
          ])
        )
      );
    setHover(null);
    suppressClick.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
    return true;
  };
  const finishTileStroke = (
    event: PointerEvent<HTMLDivElement>,
    canceled = false
  ) => {
    const stroke = tileStroke.current;
    if (!stroke || stroke.pointerId !== event.pointerId) return;
    tileStroke.current = null;
    if (canceled || stroke.exceeded || !stroke.changes.size) {
      setStrokePreview(new Map());
      if (stroke.exceeded)
        toast.error(t`Tile stroke is too long; try a shorter drag`);
      return;
    }
    setStrokeSaving(true);
    void onTileStroke([...stroke.changes.values()])
      .catch(() => undefined)
      .finally(() => {
        setStrokePreview(new Map());
        setStrokeSaving(false);
      });
  };
  const selectPosition = (point: DragPoint) => {
    if (onPlaceToken?.(point)) return;
    onSelectCell(
      cellByPosition.get(`${point.x}:${point.y}`) ?? {
        key: `${point.x}:${point.y}`,
        ...point,
        layer: '',
        label: '',
        category: '',
        color: '',
      }
    );
  };
  const startAreaDrag = (
    event: PointerEvent<HTMLElement>,
    handle: AreaHandle
  ) => {
    if (!onSetBounds || event.button !== 0) return;
    if (panMode || spacePan || navigating) return;
    if (areaDrag.current) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setHover(null);
    areaDrag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      handle,
      start: {
        minX: map.minX,
        minY: map.minY,
        width: map.width,
        height: map.height,
      },
      dragging: false,
    };
  };
  const onAreaPointerMove = (event: PointerEvent<HTMLElement>) => {
    const drag = areaDrag.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.dragging) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.dragging = true;
    }
    const px = MAP_CELL_SIZE * stateRef.current.zoom;
    setAreaDraft(
      computeAreaDrag(
        drag.start,
        drag.handle,
        Math.round(dx / px),
        Math.round(dy / px)
      )
    );
  };
  const onAreaPointerUp = (event: PointerEvent<HTMLElement>) => {
    const drag = areaDrag.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    areaDrag.current = null;
    if (drag.dragging) {
      const draft = areaDraft;
      setAreaDraft(null);
      if (
        draft &&
        (draft.minX !== map.minX ||
          draft.minY !== map.minY ||
          draft.width !== map.width ||
          draft.height !== map.height)
      )
        onSetBounds?.(draft);
    }
  };
  const onAreaPointerCancel = (event: PointerEvent<HTMLElement>) => {
    const drag = areaDrag.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    areaDrag.current = null;
    setAreaDraft(null);
  };
  const measureGesture = () => {
    const [a, b] = [...pointers.current.values()];
    if (!a) return null;
    return {
      center: b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a,
      distance: b ? Math.hypot(b.x - a.x, b.y - a.y) : 0,
    };
  };
  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const rightPan = event.button === 2 && rightClickPans;
    if (event.button !== 0 && event.button !== 1 && !rightPan) return;
    // Let the token's capture handler start rotation before canvas panning.
    if (
      rightPan &&
      !spacePan &&
      !panMode &&
      !pointers.current.size &&
      event.target instanceof Element &&
      event.target.closest('[data-token-rotatable="true"]')
    )
      return;
    // Portaled token-stack menus are not part of the canvas gesture surface.
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    )
      return;
    if (
      tileStroke.current &&
      tileStroke.current.pointerId !== event.pointerId
    ) {
      const previousStroke = tileStroke.current;
      tileStroke.current = null;
      setStrokePreview(new Map());
      pointers.current.set(previousStroke.pointerId, previousStroke.lastClient);
    }
    if (startTileStroke(event)) return;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    if (pointers.current.size === 1) suppressClick.current = false;
    if (
      pointers.current.size >= 2 ||
      panMode ||
      spacePan ||
      event.button === 1 ||
      rightPan
    ) {
      activeRotationCancelRef.current?.();
      areaDrag.current = null;
      setAreaDraft(null);
      callbacksRef.current.onNavigationStart();
      suppressClick.current = true;
      setHover(null);
      setNavigating(true);
      gesture.current = measureGesture();
      for (const id of pointers.current.keys())
        event.currentTarget.setPointerCapture(id);
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const stroke = tileStroke.current;
    if (stroke?.pointerId === event.pointerId) {
      const next = cellAt({ x: event.clientX, y: event.clientY });
      addTileStrokeSegment(stroke.last, next);
      stroke.last = next;
      stroke.lastClient = { x: event.clientX, y: event.clientY };
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (dragging) {
      // The drag preview and drop-hover highlight already show the target
      // cell, so skip hover updates while dragging. Each hover change
      // re-renders the whole canvas, which makes token drags feel laggy.
      if (hover) setHover(null);
    } else if (
      !gesture.current &&
      !areaDrag.current &&
      wheelIdleTimer.current === null
    ) {
      const next = cellAt({ x: event.clientX, y: event.clientY });
      setHover((current) =>
        current?.x === next.x && current.y === next.y ? current : next
      );
    }
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    const before = gesture.current;
    const after = measureGesture();
    if (!before || !after) return;
    // Panning uses pointer deltas; only pinch zoom needs the viewport origin.
    const rect =
      before.distance > 0
        ? event.currentTarget.getBoundingClientRect()
        : { left: 0, top: 0 };
    const nextZoom =
      before.distance > 0 && after.distance > 0
        ? Math.max(
            MIN_MAP_ZOOM,
            Math.min(
              MAX_MAP_ZOOM,
              (stateRef.current.zoom * after.distance) / before.distance
            )
          )
        : stateRef.current.zoom;
    const ratio = nextZoom / stateRef.current.zoom;
    const current = stateRef.current.camera;
    moveCamera(
      {
        x:
          after.center.x -
          rect.left -
          (before.center.x - rect.left - current.x) * ratio,
        y:
          after.center.y -
          rect.top -
          (before.center.y - rect.top - current.y) * ratio,
      },
      nextZoom,
      true
    );
    gesture.current = after;
    event.preventDefault();
    event.stopPropagation();
  };
  const pointerUp = (event: PointerEvent<HTMLDivElement>) => {
    finishTileStroke(event);
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (gesture.current) gesture.current = measureGesture();
    if (!pointers.current.size) {
      if (wheelIdleTimer.current === null) setNavigating(false);
      commitZoom();
    }
  };
  const pointerCancel = (event: PointerEvent<HTMLDivElement>) => {
    finishTileStroke(event, true);
    pointerUp(event);
  };
  const handleRotationCancelChange = useCallback(
    (cancel: (() => void) | null) => {
      activeRotationCancelRef.current = cancel;
    },
    []
  );
  useHotkey(
    'Escape',
    (event) => {
      if (
        event.target instanceof HTMLElement &&
        (event.target.closest('[role=dialog]') ||
          event.target.closest('input, textarea, select, [contenteditable]'))
      )
        return;
      if (tileStroke.current) {
        tileStroke.current = null;
        setStrokePreview(new Map());
        return;
      }
      activeRotationCancelRef.current?.();
      onSelectCell(null);
    },
    { requireReset: true }
  );

  // While dragging, the area (and the background stretched to it) previews
  // the draft; otherwise both mirror the committed map.
  const area = areaDraft ?? {
    minX: map.minX,
    minY: map.minY,
    width: map.width,
    height: map.height,
  };
  const background = areaDraft
    ? {
        x: area.minX,
        y: area.minY,
        width: area.width,
        height: area.height,
      }
    : {
        x: map.backgroundX,
        y: map.backgroundY,
        width: map.backgroundWidth,
        height: map.backgroundHeight,
      };

  useEffect(() => {
    if (!selectedCell) return;
    const viewport = viewportRef.current;
    if (!viewport) return;
    const active = document.activeElement;
    if (!active || !viewport.contains(active)) return;
    const el = viewport.querySelector<HTMLElement>(
      `[data-map-x="${selectedCell.x}"][data-map-y="${selectedCell.y}"]`
    );
    if (el && el !== active) el.focus();
  }, [selectedCell]);

  return (
    <>
      <div
        ref={viewportRef}
        tabIndex={0}
        role='region'
        aria-label={t`Map canvas. Arrow keys select a cell; Enter activates it. Space or two fingers pan.`}
        className={cn(
          'absolute inset-0 touch-none overflow-hidden bg-[#080c10] outline-none select-none focus-visible:ring-2 focus-visible:ring-sky-400 focus-visible:ring-inset',
          (panMode || spacePan) && 'cursor-grab',
          navigating && 'cursor-grabbing'
        )}
        data-map-viewport='true'
        onPointerDownCapture={pointerDown}
        onPointerMoveCapture={pointerMove}
        onPointerUpCapture={pointerUp}
        onPointerCancelCapture={pointerCancel}
        onPointerLeave={() => setHover(null)}
        onClickCapture={(event) => {
          if (suppressClick.current || panMode || spacePan) {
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
          } else if (event.key === 'Enter' && target === event.currentTarget) {
            event.preventDefault();
            selectPosition(point);
          }
        }}>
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
          {map.backgroundUrl ? (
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
          ) : null}
          {showGrid ? (
            <div
              className='pointer-events-none absolute'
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
          ) : null}
          <div
            className='pointer-events-none absolute border-2 border-slate-400/60'
            style={{
              left: area.minX * size,
              top: area.minY * size,
              width: area.width * size,
              height: area.height * size,
            }}
          />
          {hover && !navigating ? (
            <div
              className='pointer-events-none absolute border border-sky-300/60 bg-sky-300/10'
              style={{
                left: hover.x * size,
                top: hover.y * size,
                width:
                  size *
                  (tileTool === 'brush' && activeTile?.kind === 'texture'
                    ? (activeTile.width ?? 1)
                    : 1),
                height:
                  size *
                  (tileTool === 'brush' && activeTile?.kind === 'texture'
                    ? (activeTile.height ?? 1)
                    : 1),
              }}
            />
          ) : null}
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
                    region:
                      preview.kind === 'texture' ? preview.region : undefined,
                    character:
                      preview.kind === 'character'
                        ? preview.character
                        : undefined,
                    value: preview,
                  }
                : undefined
              : cellByPosition.get(key);
            return (
              <MapCanvasCell
                key={key}
                canEditToken={canEditToken}
                canWrite={canWrite}
                cell={cell}
                column={x}
                row={y}
                dimTiles={dimTiles}
                disableTokenDrag={disableTokenDrag || spacePan || navigating}
                highlighted={focusRequest?.x === x && focusRequest?.y === y}
                noteCount={notesByPosition.get(key)?.length ?? 0}
                onPlaceToken={onPlaceToken}
                onRotateToken={onRotateToken}
                onRotationCancelChange={handleRotationCancelChange}
                onSelectCell={onSelectCell}
                onSelectToken={onSelectToken}
                onViewToken={onViewToken}
                selected={selectedCell?.x === x && selectedCell?.y === y}
                selectedTokenId={selectedTokenId}
                tileAssetUrls={tileAssetUrls}
                tokens={tokensByPosition.get(key) ?? EMPTY_TOKENS}
                cellSize={size}
              />
            );
          })}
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
                    onPointerDown={(event) => startAreaDrag(event, id)}
                    onPointerMove={onAreaPointerMove}
                    onPointerUp={onAreaPointerUp}
                  />
                );
              })
            : null}
        </div>
      </div>
      {selectedToken && (
        <div
          className={cn(
            'absolute left-1/2 z-30 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-0.5 rounded-lg border border-slate-600 bg-slate-950/95 p-1 shadow-lg md:max-w-[calc(100%-5rem)] md:gap-1',
            sessionToolbar === 'open'
              ? 'top-33'
              : sessionToolbar === 'closed'
                ? 'top-20'
                : 'top-16'
          )}
          data-token-drag-cancel-zone='true'
          aria-label={t`Selected token`}>
          <MapTokenStackPopover
            canEditToken={canEditToken}
            canRemove={canRemove}
            canWrite={canWrite}
            onRemoveToken={onRemoveToken}
            onSelectToken={onSelectToken}
            onViewToken={onViewToken}
            selectedTokenId={selectedTokenId}
            tokens={
              tokensByPosition.get(
                `${selectedToken.posX}:${selectedToken.posY}`
              ) ?? []
            }
          />
          <span className='max-w-24 truncate px-1.5 text-sm md:max-w-36 md:px-2'>
            {getPlacedTokenName(selectedToken)}
          </span>
          <Button
            size='icon'
            variant='ghost'
            className='size-9'
            aria-label={t`View character sheet`}
            onClick={() => onViewToken(selectedToken.id)}>
            <BookOpen />
          </Button>
          {canEditSelected ? (
            <>
              <Button
                size='icon'
                variant='ghost'
                className='size-9'
                aria-label={t`Edit token`}
                onClick={() => onEditToken(selectedToken.id)}>
                <Pencil />
              </Button>
              <Button
                size='icon'
                variant='ghost'
                className='size-9'
                aria-label={t`Rotate left`}
                onClick={() =>
                  onRotateToken(
                    selectedToken.id,
                    (selectedToken.rotation + 315) % 360
                  )
                }>
                <RotateCcw />
              </Button>
              <Button
                size='icon'
                variant='ghost'
                className='size-9'
                aria-label={t`Rotate right`}
                onClick={() =>
                  onRotateToken(
                    selectedToken.id,
                    (selectedToken.rotation + 45) % 360
                  )
                }>
                <RotateCw />
              </Button>
            </>
          ) : null}
          {canRemove && canEditSelected ? (
            <Button
              size='icon'
              variant='ghost'
              className='size-9 text-rose-300'
              aria-label={t`Remove token`}
              onClick={() => onRemoveToken(selectedToken.id)}>
              <Trash2 />
            </Button>
          ) : null}
          <Button
            size='icon'
            variant='ghost'
            className='size-9'
            aria-label={t`Clear selection`}
            onClick={() => onSelectCell(null)}>
            <X />
          </Button>
        </div>
      )}
      <div className='pointer-events-none absolute bottom-24 left-3 rounded bg-slate-950/80 px-2 py-1 text-xs text-slate-400'>
        {hover ? `${hover.x}, ${hover.y} · ` : ''}
        {area.width} × {area.height}
      </div>
    </>
  );
}
