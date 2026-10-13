import { useLingui } from '@lingui/react/macro';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { toast } from 'sonner';

import type { GmHelperNote } from '@/db/schemas/gm-helper-note/validation';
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
  type GridBounds,
} from '@/utils/map-grid';
import { getTokensByPosition } from '@/utils/token-instance';

import {
  computeAreaDrag,
  type AreaHandle,
  type MapAreaBounds,
} from './map-canvas-area';
import { MapCanvasScene } from './map-canvas-scene';
import { MapTokenSelectionToolbar } from './map-token-selection-toolbar';
import { useMapCanvasCamera } from './use-map-canvas-camera';

const MAX_STROKE_CELLS = 512;

export interface MapFocusRequest {
  nonce: number;
  x: number;
  y: number;
}

export interface MapViewRequest {
  nonce: number;
  kind: 'fit' | 'origin';
}

interface MapCanvasProps {
  map: MapWithChunks;
  fogHidden: ReadonlySet<string>;
  fogHighlight?: ReadonlySet<string>;
  onFogHover?: (point: DragPoint | null) => void;
  getFogGroupAt?: (point: DragPoint) => string | undefined;
  onInspectFog?: (groupId: string) => void;
  fogDraft?: ReadonlySet<string>;
  canManageFog: boolean;
  onFogPaint?: (points: DragPoint[], erase: boolean) => void;
  canEditToken: (token: PlacedToken) => boolean;
  canRemove: boolean;
  moveOnly?: boolean;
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
  gmHelperNotes: GmHelperNote[];
  showGmHelperNotes: boolean;
  onOpenGmHelper: (note: GmHelperNote) => void;
  onPlaceGmHelper?: (position: DragPoint) => void;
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
  fogHidden,
  fogHighlight,
  onFogHover,
  getFogGroupAt,
  onInspectFog,
  fogDraft,
  canManageFog,
  onFogPaint,
  canEditToken,
  canRemove,
  moveOnly = false,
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
  gmHelperNotes,
  showGmHelperNotes,
  onOpenGmHelper,
  onPlaceGmHelper,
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
  const fogStroke = useRef<{ pointerId: number; last: DragPoint } | null>(null);
  const fogTool = tileTool === 'fog-add' || tileTool === 'fog-remove';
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
  const suppressClick = useRef(false);
  const pointers = useRef(new Map<number, DragPoint>());
  const gesture = useRef<{ center: DragPoint; distance: number } | null>(null);
  const resetNavigationPreview = useCallback(() => {
    activeRotationCancelRef.current?.();
    fogStroke.current = null;
    tileStroke.current = null;
    setStrokePreview(new Map());
    areaDrag.current = null;
    setAreaDraft(null);
    setHover(null);
    onFogHover?.(null);
  }, [onFogHover]);
  const resetAfterWindowBlur = useCallback(() => {
    fogStroke.current = null;
    tileStroke.current = null;
    setStrokePreview(new Map());
    areaDrag.current = null;
    setAreaDraft(null);
    setHover(null);
    onFogHover?.(null);
  }, [onFogHover]);
  const {
    commitZoom,
    moveCamera,
    navigating,
    renderRange,
    sceneRef,
    setNavigating,
    size,
    spacePan,
    stateRef,
    viewport,
    viewportRef,
    wheelIdleTimer,
  } = useMapCanvasCamera({
    focusRequest,
    gesture,
    map,
    onNavigationReset: resetNavigationPreview,
    onNavigationStart,
    onWindowBlur: resetAfterWindowBlur,
    onZoomChange,
    pointers,
    viewRequest,
    zoom,
  });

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
  const gmHelperNotesByPosition = useMemo(() => {
    const groups = new Map<string, GmHelperNote[]>();
    if (!showGmHelperNotes) return groups;
    for (const note of gmHelperNotes) {
      const key = `${note.posX}:${note.posY}`;
      const group = groups.get(key);
      if (group) group.push(note);
      else groups.set(key, [note]);
    }
    return groups;
  }, [gmHelperNotes, showGmHelperNotes]);
  const occupied = useMemo(() => {
    const positions = new Set([
      ...cellByPosition.keys(),
      ...tokensByPosition.keys(),
      ...notesByPosition.keys(),
      ...gmHelperNotesByPosition.keys(),
      ...strokePreview.keys(),
    ]);
    if (selectedCell) positions.add(`${selectedCell.x}:${selectedCell.y}`);
    return positions;
  }, [
    cellByPosition,
    tokensByPosition,
    notesByPosition,
    gmHelperNotesByPosition,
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
    if (onPlaceGmHelper) {
      onPlaceGmHelper(point);
      return;
    }
    if (fogTool) {
      onFogPaint?.([point], tileTool === 'fog-remove');
      return;
    }
    if (!canManageFog && fogHidden.has(`${point.x}:${point.y}`)) return;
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
      event.button === 0 &&
      !spacePan &&
      event.target instanceof Element &&
      event.target.closest('[data-gm-helper]')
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
    if (fogTool && event.button === 0 && !spacePan && !panMode && !navigating) {
      event.preventDefault();
      event.stopPropagation();
      suppressClick.current = true;
      if (onFogPaint && !fogStroke.current) {
        const point = cellAt({ x: event.clientX, y: event.clientY });
        fogStroke.current = { pointerId: event.pointerId, last: point };
        setHover(point);
        onFogHover?.(null);
        onFogPaint([point], tileTool === 'fog-remove');
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      return;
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
      onNavigationStart();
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
    const fog = fogStroke.current;
    if (fog?.pointerId === event.pointerId) {
      const next = cellAt({ x: event.clientX, y: event.clientY });
      const steps = Math.max(
        Math.abs(next.x - fog.last.x),
        Math.abs(next.y - fog.last.y)
      );
      if (steps) {
        const points: DragPoint[] = [];
        for (let step = 1; step <= steps; step++)
          points.push({
            x: Math.round(fog.last.x + ((next.x - fog.last.x) * step) / steps),
            y: Math.round(fog.last.y + ((next.y - fog.last.y) * step) / steps),
          });
        onFogPaint?.(points, tileTool === 'fog-remove');
        fog.last = next;
      }
      setHover((current) =>
        current?.x === next.x && current.y === next.y ? current : next
      );
      event.preventDefault();
      event.stopPropagation();
      return;
    }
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
      onFogHover?.(null);
    } else if (
      !gesture.current &&
      !areaDrag.current &&
      wheelIdleTimer.current === null
    ) {
      const next = cellAt({ x: event.clientX, y: event.clientY });
      setHover((current) =>
        current?.x === next.x && current.y === next.y ? current : next
      );
      onFogHover?.(fogTool || panMode || spacePan ? null : next);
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
    if (fogStroke.current?.pointerId === event.pointerId)
      fogStroke.current = null;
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
      if (fogStroke.current) {
        fogStroke.current = null;
        return;
      }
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
  }, [selectedCell, viewportRef]);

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
          showGrid={showGrid}
          size={size}
          spacePan={spacePan}
          strokePreview={strokePreview}
          tileAssetUrls={tileAssetUrls}
          tileTool={tileTool}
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
          sessionToolbar={sessionToolbar}
          stackTokens={
            tokensByPosition.get(
              `${selectedToken.posX}:${selectedToken.posY}`
            ) ?? []
          }
        />
      )}
      {hover && (
        <div className='pointer-events-none absolute bottom-24 left-3 rounded bg-slate-950/80 px-2 py-1 text-xs text-slate-400'>
          {`${hover.x}, ${hover.y}`}
        </div>
      )}
    </>
  );
}
