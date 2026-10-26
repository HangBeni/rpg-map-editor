import type { TokenInstance } from '@/db/schemas/token-instance/validation';
import type { DragPoint } from '@/utils/map-dnd';
import { MAX_CELL_COORDINATE, type GridBounds } from '@/utils/map-grid';
import { getTokenGridSize } from '@/utils/token-instance';

export function selectTokenIds(
  current: ReadonlySet<string>,
  ids: readonly string[],
  append = false,
  toggle = false
) {
  const next = new Set(append ? current : []);
  for (const id of ids) {
    if (toggle && next.has(id)) next.delete(id);
    else next.add(id);
  }
  return next;
}

export function tokenIntersectsSelection(
  token: Pick<TokenInstance, 'posX' | 'posY' | 'metadata'>,
  bounds: GridBounds,
  hiddenFog?: ReadonlySet<string>
) {
  const size = getTokenGridSize(token.metadata);
  for (let y = token.posY; y < token.posY + size; y++) {
    for (let x = token.posX; x < token.posX + size; x++) {
      if (
        x < bounds.maxX &&
        x + 1 > bounds.minX &&
        y < bounds.maxY &&
        y + 1 > bounds.minY &&
        !hiddenFog?.has(`${x}:${y}`)
      )
        return true;
    }
  }
  return false;
}

export function getTokenGroupMove(
  tokens: readonly Pick<TokenInstance, 'id' | 'posX' | 'posY'>[],
  selectedIds: ReadonlySet<string>,
  anchorId: string,
  target: DragPoint
) {
  const anchor = tokens.find((token) => token.id === anchorId);
  if (!anchor) return [];
  const dx = target.x - anchor.posX;
  const dy = target.y - anchor.posY;
  if (!dx && !dy) return [];
  const group = selectedIds.has(anchorId)
    ? tokens.filter((token) => selectedIds.has(token.id))
    : [anchor];
  const moved = group.map((token) => ({
    id: token.id,
    posX: token.posX + dx,
    posY: token.posY + dy,
  }));
  // Reject the whole move at the coordinate limit to preserve group spacing.
  if (
    moved.some(
      (token) =>
        Math.abs(token.posX) > MAX_CELL_COORDINATE ||
        Math.abs(token.posY) > MAX_CELL_COORDINATE
    )
  )
    return null;
  return moved;
}
