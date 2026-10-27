import { getTokenGridSize } from '@/utils/token-instance';

export function getFogGroupCenter(tiles: readonly string[]) {
  if (!tiles.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const key of tiles) {
    const [x, y] = key.split(':').map(Number) as [number, number];
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}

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
  let clipped = false;
  // Intersect world cells with the moving footprint, including fractional positions.
  const inset = cellSize * 0.1;
  for (let y = Math.floor(token.posY); y < Math.ceil(token.posY + size); y++) {
    for (
      let x = Math.floor(token.posX);
      x < Math.ceil(token.posX + size);
      x++
    ) {
      if (hidden.has(`${x}:${y}`)) {
        clipped = true;
        continue;
      }
      const left = Math.max(x, token.posX) - token.posX;
      const top = Math.max(y, token.posY) - token.posY;
      const width =
        Math.min(x + 1, token.posX + size) - Math.max(x, token.posX);
      const height =
        Math.min(y + 1, token.posY + size) - Math.max(y, token.posY);
      visible.push(
        `M${left * cellSize - inset} ${top * cellSize - inset}h${width * cellSize}v${height * cellSize}h${-width * cellSize}Z`
      );
    }
  }
  if (!clipped) return undefined;
  if (!visible.length) return 'inset(50%)';
  return `path("${visible.join('')}")`;
}
