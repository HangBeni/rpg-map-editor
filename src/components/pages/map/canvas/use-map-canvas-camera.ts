import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';

import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { DragPoint } from '@/utils/map-dnd';
import {
  MAP_CELL_SIZE,
  MAX_CELL_COORDINATE,
  MAX_MAP_ZOOM,
  MIN_MAP_ZOOM,
  getVisibleCells,
  getVisibleChunks,
  type GridBounds,
} from '@/utils/map-grid';

interface MapCanvasCameraOptions {
  map: MapWithChunks;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  onNavigationStart: () => void;
  focusRequest?: { nonce: number; x: number; y: number } | null;
  viewRequest?: { nonce: number; kind: 'fit' } | null;
  onNavigationReset: () => void;
  onWindowBlur: () => void;
  pointers: RefObject<Map<number, DragPoint>>;
  gesture: RefObject<{ center: DragPoint; distance: number } | null>;
}

export function useMapCanvasCamera({
  focusRequest,
  map,
  onNavigationReset,
  onWindowBlur,
  pointers,
  gesture,
  onNavigationStart,
  onZoomChange,
  viewRequest,
  zoom,
}: MapCanvasCameraOptions) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [renderRange, setRenderRange] = useState<GridBounds | null>(null);
  const renderRangeRef = useRef<GridBounds | null>(null);
  const [spacePan, setSpacePan] = useState(false);
  const [navigating, setNavigating] = useState(false);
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
    scene.style.transform = `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${liveZoom / rendered.zoom})`;
    // Keep helper markers at a fixed screen size during live zoom gestures.
    scene.style.setProperty(
      '--map-overlay-scale',
      String(rendered.zoom / liveZoom)
    );
    viewportElement.dataset.cameraX = String(camera.x);
    viewportElement.dataset.cameraY = String(camera.y);
    viewportElement.dataset.cellSize = String(MAP_CELL_SIZE * liveZoom);
    if (!rendered.width || !rendered.height) return;

    const nextRange = getVisibleChunks(
      getVisibleCells(camera, rendered.width, rendered.height, liveZoom),
      rendered.chunkSize
    );
    const previous = renderRangeRef.current;
    const covered =
      previous &&
      nextRange.minX + 1 >= previous.minX &&
      nextRange.minY + 1 >= previous.minY &&
      nextRange.maxX - 1 <= previous.maxX &&
      nextRange.maxY - 1 <= previous.maxY;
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
    const element = viewportRef.current;
    if (!element) return;
    const resize = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      const previous = renderedViewRef.current;
      // Keep the same cell in the center while the editor drawers resize.
      if (map.kind === 'saved' && previous.width && previous.height) {
        const { camera } = stateRef.current;
        moveCamera({
          x: camera.x + (width - previous.width) / 2,
          y: camera.y + (height - previous.height) / 2,
        });
      }
      setViewport({ width, height });
    });
    resize.observe(element);
    return () => resize.disconnect();
  }, [map.kind, moveCamera]);
  useLayoutEffect(() => {
    if (zoom !== previousZoom.current)
      zoomAt(zoom, { x: viewport.width / 2, y: viewport.height / 2 });
  }, [zoom, viewport.width, viewport.height, zoomAt]);
  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      if (wheelIdleTimer.current === null) {
        onNavigationReset();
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
        const rect = element.getBoundingClientRect();
        zoomAt(
          stateRef.current.zoom * Math.exp(-event.deltaY * unit * 0.01),
          { x: event.clientX - rect.left, y: event.clientY - rect.top },
          true
        );
      } else {
        const current = stateRef.current.camera;
        // Dampen only the excess to avoid a speed jump at the threshold.
        // shortcut: fast trackpad flicks are damped too; use device detection if needed.
        const damp = (delta: number) =>
          unit === 1 && Math.abs(delta) > 32
            ? Math.sign(delta) * (32 + (Math.abs(delta) - 32) * 0.25)
            : delta;
        moveCamera(
          {
            x:
              current.x -
              (event.shiftKey ? damp(event.deltaY) : damp(event.deltaX)) * unit,
            y: current.y - (event.shiftKey ? 0 : damp(event.deltaY)) * unit,
          },
          stateRef.current.zoom,
          true
        );
      }
    };
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, [moveCamera, onNavigationReset, zoomAt, commitZoom, gesture]);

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
        viewportRef.current?.contains(target) &&
        target === viewportRef.current
      ) {
        event.preventDefault();
        setSpacePan(true);
      }
    };
    const up = (event: globalThis.KeyboardEvent) => {
      if (event.code === 'Space') setSpacePan(false);
    };
    const blur = () => {
      setSpacePan(false);
      pointers.current.clear();
      gesture.current = null;
      onWindowBlur();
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
  }, [commitZoom, onWindowBlur, pointers, gesture]);

  const size = MAP_CELL_SIZE * zoom;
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
  }, [viewRequest, viewport, map, moveCamera]);

  return {
    commitZoom,
    moveCamera,
    navigating,
    renderRange,
    sceneRef,
    size,
    setNavigating,
    spacePan,
    stateRef,
    viewport,
    viewportRef,
    wheelIdleTimer,
  };
}
