import { getTokenGridSize } from '@/utils/token-instance';

export function getHiddenFogTiles(
  groups: readonly { revealed: boolean; tiles: Iterable<string> }[]
) {
  const hidden = new Set<string>();
  for (const group of groups) {
    if (!group.revealed) for (const key of group.tiles) hidden.add(key);
  }
  return hidden;
}

export function isTokenVisibleThroughFog(
  token: { posX: number; posY: number; metadata: Record<string, unknown> },
  hidden: ReadonlySet<string>
) {
  const size = getTokenGridSize(token.metadata);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!hidden.has(`${token.posX + x}:${token.posY + y}`)) return true;
    }
  }
  return false;
}

export function getTokenFogClipPath(
  token: { posX: number; posY: number; metadata: Record<string, unknown> },
  hidden: ReadonlySet<string>,
  cellSize: number
) {
  if (!hidden.size) return undefined;
  const size = getTokenGridSize(token.metadata);
  const visible: string[] = [];
  // The marker is inset by 0.1 cells inside its grid footprint.
  const inset = cellSize * 0.1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!hidden.has(`${token.posX + x}:${token.posY + y}`))
        visible.push(
          `M${x * cellSize - inset} ${y * cellSize - inset}h${cellSize}v${cellSize}h${-cellSize}Z`
        );
    }
  }
  if (visible.length === size * size) return undefined;
  if (!visible.length) return 'inset(50%)';
  return `path("${visible.join('')}")`;
}
