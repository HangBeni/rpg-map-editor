import type { PointerEvent, RefObject, Dispatch, SetStateAction } from 'react';
import { toast } from 'sonner';

import type {
  TileAppearance,
  TileStrokeChange,
} from '@/db/schemas/tile-definition/validation';
import type { ParsedCell, EditorTool } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import { MAX_CELL_COORDINATE } from '@/utils/map-grid';
import {
  rotatedCellToOriginal,
  rotatedFootprint,
  type TileRotation,
} from '@/utils/tile-rotation';

export interface MapTileStroke {
  pointerId: number;
  last: DragPoint;
  lastClient: DragPoint;
  changes: Map<string, TileStrokeChange>;
  exceeded: boolean;
}
const MAX_STROKE_CELLS = 512;

export function useMapTileStroke({
  tileStroke,
  tileTool,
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
  tooLongMessage,
  tileRotation = 0,
}: {
  tileStroke: RefObject<MapTileStroke | null>;
  tileTool: EditorTool;
  activeTile: TileAppearance | null;
  terrainCellByPosition: Map<string, ParsedCell>;
  setStrokePreview: Dispatch<
    SetStateAction<Map<string, TileAppearance | null>>
  >;
  canPaintTiles: boolean;
  strokeSaving: boolean;
  pointers: RefObject<Map<number, DragPoint>>;
  panMode: boolean;
  spacePan: boolean;
  wheelIdleTimer: RefObject<ReturnType<typeof setTimeout> | null>;
  cellAt: (point: DragPoint) => DragPoint;
  setHover: Dispatch<SetStateAction<DragPoint | null>>;
  suppressClick: RefObject<boolean>;
  setStrokeSaving: Dispatch<SetStateAction<boolean>>;
  onTileStroke: (changes: TileStrokeChange[]) => Promise<void>;
  tooLongMessage: string;
  tileRotation?: TileRotation;
}) {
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
      const rotation = tileRotation;
      const footprint = rotatedFootprint(width, height, rotation);
      if (
        position.x + footprint.width - 1 > MAX_CELL_COORDINATE ||
        position.y + footprint.height - 1 > MAX_CELL_COORDINATE
      ) {
        stroke.exceeded = true;
        return;
      }
      for (let j = 0; j < footprint.height; j++) {
        for (let i = 0; i < footprint.width; i++) {
          const { col, row } = rotatedCellToOriginal(
            width,
            height,
            rotation,
            i,
            j
          );
          const key = `${position.x + i}:${position.y + j}`;
          stroke.changes.set(key, {
            x: position.x + i,
            y: position.y + j,
            expected: (terrainCellByPosition.get(key)?.value ??
              null) as TileStrokeChange['expected'],
            next: {
              ...activeTile,
              region: { x: col, y: row, width, height },
              ...(rotation ? { rotation } : {}),
            },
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
    const next =
      tileTool === 'erase'
        ? null
        : activeTile?.kind === 'texture'
          ? { ...activeTile, rotation: tileRotation }
          : activeTile;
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
  const finishTileStroke = async (
    event: PointerEvent<HTMLDivElement>,
    canceled = false
  ) => {
    const stroke = tileStroke.current;
    if (!stroke || stroke.pointerId !== event.pointerId) return;
    tileStroke.current = null;
    if (canceled || stroke.exceeded || !stroke.changes.size) {
      setStrokePreview(new Map());
      if (stroke.exceeded) toast.error(tooLongMessage);
      return;
    }
    setStrokeSaving(true);
    try {
      await onTileStroke([...stroke.changes.values()]);
    } catch {
      // A failed stroke is already reported by the paint mutation.
    } finally {
      setStrokePreview(new Map());
      setStrokeSaving(false);
    }
  };

  return { addTileStrokeSegment, startTileStroke, finishTileStroke };
}
