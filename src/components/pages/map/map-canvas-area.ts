import { MAX_CELL_COORDINATE } from '@/utils/map-grid';

export interface MapAreaBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
}

export type AreaHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export function computeAreaDrag(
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
