import { useLingui } from '@lingui/react/macro';
import { useHotkey } from '@tanstack/react-hotkeys';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import type {
  TileAppearance,
  TileStrokeChange,
} from '@/db/schemas/tile-definition/validation';
import type { DragPoint } from '@/utils/map-dnd';
import {
  type GridBounds,
  MAP_CELL_SIZE,
  MIN_MAP_ZOOM,
  MAX_MAP_ZOOM,
  MAX_CELL_COORDINATE,
} from '@/utils/map-grid';
import { tokenIntersectsSelection } from '@/utils/token-selection';

import {
  computeAreaDrag,
  getMapAreaPreview,
  type AreaHandle,
  type MapAreaBounds,
} from './map-canvas-area';
import type { MapCanvasProps } from './map-canvas-types';
import { useMapCanvasCamera } from './use-map-canvas-camera';
import { useMapCanvasIndexes } from './use-map-canvas-indexes';
import { useMapTileStroke } from './use-map-tile-stroke';

export function useMapCanvas({
  map,
  fogHidden,
  onFogHover,
  canManageFog,
  onFogPaint,
  canEditToken,
  canWrite,
  cells,
  tileTool,
  tileRotation,
  activeTile,
  canPaintTiles,
  onTileStroke,
  dragging,
  focusRequest,
  viewRequest,
  notesByPosition,
  gmHelperNotes,
  showGmHelperNotes,
  onPlaceGmHelper,
  panMode,
  rightClickPans,
  zoom,
  onZoomChange,
  onViewportChange,
  onNavigationStart,
  onSetBounds,
  onPlaceToken,
  onSelectCell,
  onSelectTokens,
  placingToken,
  selectedCell,
  selectedTokenId,
  tokens,
}: MapCanvasProps) {
  const { t } = useLingui();
  const [selectionBounds, setSelectionBounds] = useState<GridBounds | null>(
    null
  );
  const selectionDrag = useRef<{
    pointerId: number;
    start: DragPoint;
    startClient: DragPoint;
    append: boolean;
    bounds: GridBounds | null;
  } | null>(null);
  const cancelSelectionDrag = useCallback(() => {
    selectionDrag.current = null;
    setSelectionBounds(null);
  }, []);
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
    cancelSelectionDrag();
    fogStroke.current = null;
    tileStroke.current = null;
    setStrokePreview((current) => (current.size ? new Map() : current));
    areaDrag.current = null;
    setAreaDraft(null);
    setHover(null);
    onFogHover?.(null);
  }, [onFogHover, cancelSelectionDrag]);
  const resetAfterWindowBlur = useCallback(() => {
    cancelSelectionDrag();
    fogStroke.current = null;
    tileStroke.current = null;
    setStrokePreview((current) => (current.size ? new Map() : current));
    areaDrag.current = null;
    setAreaDraft(null);
    setHover(null);
    onFogHover?.(null);
  }, [onFogHover, cancelSelectionDrag]);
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
  const renderBounds = useMemo(
    () => ({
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
    }),
    [renderRange, map.chunkSize]
  );
  useEffect(() => {
    if (renderRange) onViewportChange(renderRange);
  }, [renderRange, onViewportChange]);
  const {
    cellByPosition,
    terrainCellByPosition,
    tokensByPosition,
    gmHelperNotesByPosition,
    occupied,
  } = useMapCanvasIndexes({
    cells,
    tokens,
    gmHelperNotes,
    showGmHelperNotes,
    notesByPosition,
    selectedCell,
    strokePreview,
  });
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
  const worldAt = (point: DragPoint) => {
    const rect = viewportRef.current!.getBoundingClientRect();
    const { camera, zoom } = stateRef.current;
    return {
      x: (point.x - rect.left - camera.x) / (MAP_CELL_SIZE * zoom),
      y: (point.y - rect.top - camera.y) / (MAP_CELL_SIZE * zoom),
    };
  };
  const { addTileStrokeSegment, startTileStroke, finishTileStroke } =
    useMapTileStroke({
      tileStroke,
      tileTool,
      tileRotation,
      activeTile,
      terrainCellByPosition,
      setStrokePreview,
      canPaintTiles,
      strokeSaving,
      pointers,
      panMode,
      spacePan,
      wheelIdleTimer,
      cellAt,
      setHover,
      suppressClick,
      setStrokeSaving,
      onTileStroke,
      tooLongMessage: t`Tile stroke is too long; try a shorter drag`,
    });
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
    const next = computeAreaDrag(
      drag.start,
      drag.handle,
      Math.round(dx / px),
      Math.round(dy / px)
    );
    setAreaDraft((current) =>
      current &&
      current.minX === next.minX &&
      current.minY === next.minY &&
      current.width === next.width &&
      current.height === next.height
        ? current
        : next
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
      setStrokePreview((current) => (current.size ? new Map() : current));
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
      onSelectTokens &&
      tileTool === 'select' &&
      !placingToken &&
      !onPlaceGmHelper &&
      !panMode &&
      !spacePan &&
      !navigating &&
      !dragging &&
      event.button === 0 &&
      event.pointerType !== 'touch' &&
      pointers.current.size === 1 &&
      event.target instanceof Element &&
      !event.target.closest('[data-map-token], [data-map-area-handle], button')
    ) {
      const point = { x: event.clientX, y: event.clientY };
      selectionDrag.current = {
        pointerId: event.pointerId,
        start: worldAt(point),
        startClient: point,
        append: event.metaKey || event.ctrlKey,
        bounds: null,
      };
    }
    if (
      pointers.current.size >= 2 ||
      panMode ||
      spacePan ||
      event.button === 1 ||
      rightPan
    ) {
      activeRotationCancelRef.current?.();
      cancelSelectionDrag();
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
    const selection = selectionDrag.current;
    if (selection?.pointerId === event.pointerId && !(event.buttons & 1)) {
      cancelSelectionDrag();
      pointers.current.delete(event.pointerId);
      return;
    } else if (selection?.pointerId === event.pointerId && !gesture.current) {
      const point = { x: event.clientX, y: event.clientY };
      if (
        selection.bounds ||
        Math.hypot(
          point.x - selection.startClient.x,
          point.y - selection.startClient.y
        ) >= 4
      ) {
        const end = worldAt(point);
        selection.bounds = {
          minX: Math.min(selection.start.x, end.x),
          minY: Math.min(selection.start.y, end.y),
          maxX: Math.max(selection.start.x, end.x),
          maxY: Math.max(selection.start.y, end.y),
        };
        setSelectionBounds(selection.bounds);
        suppressClick.current = true;
        setHover(null);
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
    }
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
    const selection = selectionDrag.current;
    if (selection?.pointerId === event.pointerId) {
      if (selection.bounds) {
        const bounds = selection.bounds;
        onSelectTokens?.(
          tokens
            .filter((token) =>
              tokenIntersectsSelection(
                token,
                bounds,
                canManageFog ? undefined : fogHidden
              )
            )
            .map((token) => token.id),
          selection.append
        );
      }
      cancelSelectionDrag();
    }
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
    cancelSelectionDrag();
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
      if (selectionDrag.current) {
        cancelSelectionDrag();
        return;
      }
      if (fogStroke.current) {
        fogStroke.current = null;
        return;
      }
      if (tileStroke.current) {
        tileStroke.current = null;
        setStrokePreview((current) => (current.size ? new Map() : current));
        return;
      }
      activeRotationCancelRef.current?.();
      onSelectCell(null);
    },
    { requireReset: true }
  );

  const { area, background } = getMapAreaPreview(map, areaDraft);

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

  return {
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
  };
}
