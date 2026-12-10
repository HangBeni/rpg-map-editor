/** Cell coordinates are independent of zoom, pixels, and map bounds. */
export const MAP_CELL_SIZE = 64;
export const DEFAULT_CHUNK_SIZE = 32;
export const MAX_TOKEN_GRID_SIZE = 10;
export const MIN_MAP_ZOOM = 0.1;
export const MAX_MAP_ZOOM = 2.5;
// Keep arithmetic and persisted PostgreSQL integer coordinates well within range.
export const MAX_CELL_COORDINATE = 1_000_000;

export interface GridBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Visible cell bounds are half-open; chunk query bounds are inclusive. */
export function getVisibleCells(
  camera: { x: number; y: number },
  width: number,
  height: number,
  zoom: number
): GridBounds {
  const size = MAP_CELL_SIZE * zoom;
  return {
    minX: Math.max(-MAX_CELL_COORDINATE, Math.floor(-camera.x / size)),
    minY: Math.max(-MAX_CELL_COORDINATE, Math.floor(-camera.y / size)),
    maxX: Math.min(
      MAX_CELL_COORDINATE + 1,
      Math.ceil((width - camera.x) / size)
    ),
    maxY: Math.min(
      MAX_CELL_COORDINATE + 1,
      Math.ceil((height - camera.y) / size)
    ),
  };
}

export function getVisibleChunks(bounds: GridBounds, size: number): GridBounds {
  return {
    minX: Math.floor(bounds.minX / size) - 1,
    minY: Math.floor(bounds.minY / size) - 1,
    maxX: Math.floor((bounds.maxX - 1) / size) + 1,
    maxY: Math.floor((bounds.maxY - 1) / size) + 1,
  };
}
