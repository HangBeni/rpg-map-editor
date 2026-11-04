export type TileRotation = 0 | 90 | 180 | 270;

export const TILE_ROTATIONS: readonly TileRotation[] = [0, 90, 180, 270];

export function nextTileRotation(rotation: TileRotation): TileRotation {
  const index = TILE_ROTATIONS.indexOf(rotation);
  return TILE_ROTATIONS[(index + 1) % TILE_ROTATIONS.length] ?? 0;
}

/**
 * Footprint (in cells) a tile occupies after rotation. 90/270 swap the axes.
 */
export function rotatedFootprint(
  width: number,
  height: number,
  rotation: TileRotation
) {
  if (rotation === 90 || rotation === 270)
    return { width: height, height: width };
  return { width, height };
}

/**
 * Which original sub-cell (col, row) is shown by cell (i, j) of the rotated
 * footprint. Used when stamping a rotated tile.
 */
export function rotatedCellToOriginal(
  width: number,
  height: number,
  rotation: TileRotation,
  i: number,
  j: number
) {
  switch (rotation) {
    case 90:
      return { col: j, row: height - 1 - i };
    case 180:
      return { col: width - 1 - i, row: height - 1 - j };
    case 270:
      return { col: width - 1 - j, row: i };
    default:
      return { col: i, row: j };
  }
}

/**
 * Inverse of {@link rotatedCellToOriginal}: the rotated-footprint position
 * (i, j) that displays original sub-cell (col, row). Used by the renderer.
 */
export function originalCellToRotated(
  width: number,
  height: number,
  rotation: TileRotation,
  col: number,
  row: number
) {
  switch (rotation) {
    case 90:
      return { i: height - 1 - row, j: col };
    case 180:
      return { i: width - 1 - col, j: height - 1 - row };
    case 270:
      return { i: row, j: width - 1 - col };
    default:
      return { i: col, j: row };
  }
}
