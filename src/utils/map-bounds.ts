export const MAP_BOUNDS_ERROR = 'This action is outside the map bounds.';

export function isMapBoundsError(error: unknown) {
  return Error.isError(error) && error.message === MAP_BOUNDS_ERROR;
}

export function isMapPlacementWithinBounds(
  map: { minX: number; minY: number; width: number; height: number },
  x: number,
  y: number,
  size = 1
) {
  return (
    x >= map.minX &&
    y >= map.minY &&
    x + size <= map.minX + map.width &&
    y + size <= map.minY + map.height
  );
}
