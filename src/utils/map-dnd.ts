import type { DragMoveEvent } from '@dnd-kit/core';

import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

export type TokenTemplateDragData = {
  kind: 'token-template';
  templateId: string;
  name: string;
  tokenType: string;
  gridSize: number;
};

export type TokenInstanceDragData = {
  kind: 'token-instance';
  tokenId: string;
  x: number;
  y: number;
  name: string;
  tokenType: string;
  gridSize: number;
};

export type MapDragData = TokenTemplateDragData | TokenInstanceDragData;
export type DragPoint = { x: number; y: number };
export type CellDropTarget = DragPoint & { element: HTMLElement };

export function getTokenInstanceDragId(tokenId: string) {
  return `token-instance:${tokenId}`;
}

export function getTokenTemplateDragId(templateId: string) {
  return `token-template:${templateId}`;
}

export function isMapDragData(value: unknown): value is MapDragData {
  if (!value || typeof value !== 'object') return false;
  const data = value as Partial<MapDragData>;

  if (data.kind === 'token-template') {
    return (
      typeof data.templateId === 'string' &&
      typeof data.name === 'string' &&
      typeof data.tokenType === 'string' &&
      typeof data.gridSize === 'number'
    );
  }

  return (
    data.kind === 'token-instance' &&
    typeof data.tokenId === 'string' &&
    typeof data.x === 'number' &&
    typeof data.y === 'number' &&
    typeof data.name === 'string' &&
    typeof data.tokenType === 'string' &&
    typeof data.gridSize === 'number'
  );
}

export function getClientPoint(event: Event): DragPoint | null {
  if (!('clientX' in event) || !('clientY' in event)) return null;
  if (typeof event.clientX !== 'number' || typeof event.clientY !== 'number') {
    return null;
  }

  return { x: event.clientX, y: event.clientY };
}

export function getDragPoint(event: Pick<DragMoveEvent, 'active'>) {
  const rect =
    event.active.rect.current.translated ?? event.active.rect.current.initial;
  if (!rect) return null;

  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function getClosestElementFromPoint(x: number, y: number, selector: string) {
  if (typeof document === 'undefined') return null;

  for (const element of document.elementsFromPoint(x, y)) {
    if (!(element instanceof HTMLElement)) continue;

    const match = element.matches(selector)
      ? element
      : element.closest(selector);
    if (match instanceof HTMLElement) return match;
  }

  return null;
}

export function getCellDropFromPoint(
  x: number,
  y: number
): CellDropTarget | null {
  const element = getClosestElementFromPoint(x, y, '[data-map-cell]');
  const canvas = getClosestElementFromPoint(x, y, '[data-map-viewport]');
  if (canvas) {
    const rect = canvas.getBoundingClientRect();
    const size = Number(canvas.dataset.cellSize);
    const cameraX = Number(canvas.dataset.cameraX);
    const cameraY = Number(canvas.dataset.cameraY);
    if (
      !Number.isFinite(size) ||
      size <= 0 ||
      !Number.isFinite(cameraX) ||
      !Number.isFinite(cameraY)
    )
      return null;
    const cellX = Math.floor((x - rect.left - cameraX) / size);
    const cellY = Math.floor((y - rect.top - cameraY) / size);
    if (
      Math.abs(cellX) > MAX_CELL_COORDINATE ||
      Math.abs(cellY) > MAX_CELL_COORDINATE
    )
      return null;
    return {
      element:
        element &&
        Number(element.dataset.mapX) === cellX &&
        Number(element.dataset.mapY) === cellY
          ? element
          : canvas,
      x: cellX,
      y: cellY,
    };
  }

  if (!element) return null;

  const cellX = Number.parseInt(element.dataset.mapX ?? '', 10);
  const cellY = Number.parseInt(element.dataset.mapY ?? '', 10);
  if (!Number.isInteger(cellX) || !Number.isInteger(cellY)) return null;

  return { element, x: cellX, y: cellY };
}

export function getCancelZoneFromPoint(x: number, y: number) {
  return getClosestElementFromPoint(x, y, '[data-token-drag-cancel-zone]');
}
