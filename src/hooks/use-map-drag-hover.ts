import type {
  DragEndEvent,
  DragMoveEvent,
  DragStartEvent,
} from '@dnd-kit/core';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  type DragPoint,
  getCancelZoneFromPoint,
  getCellDropFromPoint,
  getClientPoint,
  getDragPoint,
  isMapDragData,
  type MapDragData,
} from '@/utils/map-dnd';
import type { TokenMovementPreview } from '@/utils/token-movement';

export function useMapDragHover() {
  const [activeDragData, setActiveDragData] = useState<MapDragData | null>(
    null
  );
  const [cancelingTemplateDrop, setCancelingTemplateDrop] = useState(false);
  const [movementPreview, setMovementPreview] =
    useState<TokenMovementPreview | null>(null);
  const cancelZoneRef = useRef<HTMLElement | null>(null);
  const hoverFrameRef = useRef<number | null>(null);
  const hoveredCellRef = useRef<HTMLElement | null>(null);
  const latestPointerPointRef = useRef<DragPoint | null>(null);
  const pendingHoverRef = useRef<{
    dragData: MapDragData;
    point: DragPoint;
  } | null>(null);

  const setHoveredCell = useCallback((cell: HTMLElement | null) => {
    if (hoveredCellRef.current === cell) return;
    if (hoveredCellRef.current) {
      delete hoveredCellRef.current.dataset.dropHover;
    }
    if (cell) {
      cell.dataset.dropHover = 'true';
    }
    hoveredCellRef.current = cell;
  }, []);

  const setCancelZone = useCallback((zone: HTMLElement | null) => {
    if (cancelZoneRef.current === zone) return;
    if (cancelZoneRef.current) {
      delete cancelZoneRef.current.dataset.tokenDragCancelActive;
    }
    if (zone) {
      zone.dataset.tokenDragCancelActive = 'true';
    }
    cancelZoneRef.current = zone;
    setCancelingTemplateDrop(zone !== null);
  }, []);

  const updatePointerPoint = useCallback((event: PointerEvent) => {
    latestPointerPointRef.current = getClientPoint(event);
  }, []);

  const stopTrackingPointer = useCallback(() => {
    window.removeEventListener('pointermove', updatePointerPoint);
    window.removeEventListener('pointerup', updatePointerPoint);
  }, [updatePointerPoint]);

  const startTrackingPointer = useCallback(() => {
    stopTrackingPointer();
    window.addEventListener('pointermove', updatePointerPoint, {
      passive: true,
    });
    window.addEventListener('pointerup', updatePointerPoint, {
      passive: true,
    });
  }, [stopTrackingPointer, updatePointerPoint]);

  const clear = useCallback(() => {
    if (hoverFrameRef.current !== null) {
      window.cancelAnimationFrame(hoverFrameRef.current);
      hoverFrameRef.current = null;
    }
    stopTrackingPointer();
    latestPointerPointRef.current = null;
    pendingHoverRef.current = null;
    setMovementPreview(null);
    setHoveredCell(null);
    setCancelZone(null);
  }, [setCancelZone, setHoveredCell, stopTrackingPointer]);

  const applyHover = useCallback(
    (point: DragPoint, dragData: MapDragData) => {
      const cancelZone = getCancelZoneFromPoint(point.x, point.y);
      if (cancelZone) {
        setMovementPreview(null);
        setHoveredCell(null);
        setCancelZone(dragData.kind === 'token-template' ? cancelZone : null);
        return;
      }

      setCancelZone(null);
      const cell = getCellDropFromPoint(point.x, point.y);
      setHoveredCell(cell?.element ?? null);
      setMovementPreview((previous) => {
        if (dragData.kind !== 'token-instance' || !cell) return null;
        if (previous?.to.x === cell.x && previous.to.y === cell.y)
          return previous;
        return {
          from: { x: dragData.x, y: dragData.y },
          to: { x: cell.x, y: cell.y },
        };
      });
    },
    [setCancelZone, setHoveredCell]
  );

  const onDragStart = useCallback(
    (event: DragStartEvent) => {
      const dragData = event.active.data.current;
      clear();
      latestPointerPointRef.current = getClientPoint(event.activatorEvent);
      if (isMapDragData(dragData)) {
        startTrackingPointer();
        setActiveDragData(dragData);
        return;
      }

      setActiveDragData(null);
    },
    [clear, startTrackingPointer]
  );

  const onDragMove = useCallback(
    (event: DragMoveEvent) => {
      const dragData = event.active.data.current;
      const point = latestPointerPointRef.current ?? getDragPoint(event);
      if (!isMapDragData(dragData) || !point) return;

      pendingHoverRef.current = { dragData, point };
      if (hoverFrameRef.current !== null) return;

      hoverFrameRef.current = window.requestAnimationFrame(() => {
        hoverFrameRef.current = null;
        const pendingHover = pendingHoverRef.current;
        pendingHoverRef.current = null;
        if (pendingHover) applyHover(pendingHover.point, pendingHover.dragData);
      });
    },
    [applyHover]
  );

  const getDrop = useCallback((event: DragEndEvent) => {
    const dragData = event.active.data.current;
    const point = latestPointerPointRef.current ?? getDragPoint(event);
    if (!isMapDragData(dragData) || !point) return null;
    if (getCancelZoneFromPoint(point.x, point.y)) return null;

    const cell = getCellDropFromPoint(point.x, point.y);
    return cell ? ({ kind: 'cell', cell, dragData } as const) : null;
  }, []);

  const finishDrag = useCallback(() => {
    clear();
    setActiveDragData(null);
  }, [clear]);

  useEffect(() => finishDrag, [finishDrag]);

  return {
    activeDragData,
    cancelingTemplateDrop,
    movementPreview,
    finishDrag,
    getDrop,
    onDragMove,
    onDragStart,
  };
}
