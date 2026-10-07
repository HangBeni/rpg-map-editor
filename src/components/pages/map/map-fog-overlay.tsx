import { useId, useMemo } from 'react';

import type { EditorTool } from '@/utils/editor-types';
import type { DragPoint } from '@/utils/map-dnd';
import type { GridBounds } from '@/utils/map-grid';

const FOG_TEXTURE_VARIANTS = [0, 1, 2, 3];
const FOG_PATTERN_SIZE = 10;
const FOG_CLOUD_SIZE = 3;
const EMPTY_TILES: ReadonlySet<string> = new Set();
const FOG_CLOUDS = Array.from({ length: 10 }, (_, index) => {
  // Stable random offsets for ten clouds in a 10x10 tile pattern.
  let hash = Math.imul(index + 1, 73856093);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  const column = index % 2;
  const row = Math.floor(index / 2);
  const offsetX = (hash & 0xffff) / 0x10000;
  const offsetY = (hash >>> 16) / 0x10000;
  return {
    x: column * 5 + offsetX * 5 - FOG_CLOUD_SIZE / 2,
    y: row * 2 + offsetY * 2 - FOG_CLOUD_SIZE / 2,
    variant: (hash >>> 8) & 3,
  };
}).flatMap((cloud) => {
  // Wrap clouds across pattern edges so the repeated field has no cut seams.
  const copies: { x: number; y: number; variant: number }[] = [];
  for (const dx of [-FOG_PATTERN_SIZE, 0, FOG_PATTERN_SIZE]) {
    for (const dy of [-FOG_PATTERN_SIZE, 0, FOG_PATTERN_SIZE]) {
      const x = cloud.x + dx;
      const y = cloud.y + dy;
      if (
        x < FOG_PATTERN_SIZE &&
        x + FOG_CLOUD_SIZE > 0 &&
        y < FOG_PATTERN_SIZE &&
        y + FOG_CLOUD_SIZE > 0
      )
        copies.push({ x, y, variant: cloud.variant });
    }
  }
  return copies;
});

function visibleTile(key: string, bounds: GridBounds): DragPoint | undefined {
  const [x, y] = key.split(':').map(Number);
  if (
    x === undefined ||
    y === undefined ||
    x < bounds.minX ||
    x >= bounds.maxX ||
    y < bounds.minY ||
    y >= bounds.maxY
  )
    return undefined;
  return { x, y };
}

function tilePath(keys: Iterable<string>, bounds: GridBounds) {
  const segments: string[] = [];
  for (const key of keys) {
    const tile = visibleTile(key, bounds);
    if (tile) segments.push(`M${tile.x} ${tile.y}h1v1h-1Z`);
  }
  return segments.join('');
}

function outlinePath(tiles: ReadonlySet<string>, bounds: GridBounds) {
  const segments: string[] = [];
  for (const key of tiles) {
    const tile = visibleTile(key, bounds);
    if (!tile) continue;
    const { x, y } = tile;
    if (!tiles.has(`${x}:${y - 1}`)) segments.push(`M${x} ${y}h1`);
    if (!tiles.has(`${x + 1}:${y}`)) segments.push(`M${x + 1} ${y}v1`);
    if (!tiles.has(`${x}:${y + 1}`)) segments.push(`M${x} ${y + 1}h1`);
    if (!tiles.has(`${x - 1}:${y}`)) segments.push(`M${x} ${y}v1`);
  }
  return segments.join('');
}

function hoverIconPath(
  { x, y }: DragPoint,
  tool: EditorTool,
  inDraft: boolean
) {
  if (tool === 'fog-add' && inDraft)
    return `M${x + 0.3} ${y + 0.5}l.13 .13l.27 -.28`;
  const minus = `M${x + 0.3} ${y + 0.5}h.4`;
  return tool === 'fog-add' ? `${minus}M${x + 0.5} ${y + 0.3}v.4` : minus;
}

export function MapFogOverlay({
  hidden,
  draft,
  highlight,
  hover,
  tool,
  canManage,
  bounds,
  size,
}: {
  hidden: ReadonlySet<string>;
  draft?: ReadonlySet<string>;
  highlight?: ReadonlySet<string>;
  hover: DragPoint | null;
  tool: EditorTool;
  canManage: boolean;
  bounds: GridBounds;
  size: number;
}) {
  const { minX, minY, maxX, maxY } = bounds;
  const width = maxX - minX;
  const height = maxY - minY;
  const textureId = useId();
  const fogPath = useMemo(
    () => tilePath(hidden, { minX, minY, maxX, maxY }),
    [hidden, minX, minY, maxX, maxY]
  );
  const draftPath = useMemo(
    () => tilePath(draft ?? EMPTY_TILES, { minX, minY, maxX, maxY }),
    [draft, minX, minY, maxX, maxY]
  );
  const highlightPath = useMemo(
    () => tilePath(highlight ?? EMPTY_TILES, { minX, minY, maxX, maxY }),
    [highlight, minX, minY, maxX, maxY]
  );
  const highlightOutline = useMemo(
    () => outlinePath(highlight ?? EMPTY_TILES, { minX, minY, maxX, maxY }),
    [highlight, minX, minY, maxX, maxY]
  );
  const painting = !!draft && (tool === 'fog-add' || tool === 'fog-remove');
  const inDraft = !!hover && !!draft?.has(`${hover.x}:${hover.y}`);
  const changesTile = tool === 'fog-remove' ? inDraft : !inDraft;
  const hoverColor =
    tool === 'fog-remove'
      ? 'var(--color-map-fog-remove)'
      : 'var(--color-map-fog-draft)';
  if (width <= 0 || height <= 0) return null;
  return (
    <svg
      aria-hidden
      className='pointer-events-none absolute z-40'
      viewBox={`${minX} ${minY} ${width} ${height}`}
      style={{
        left: minX * size,
        top: minY * size,
        width: width * size,
        height: height * size,
      }}>
      <defs>
        <mask
          id={`${textureId}-atlas`}
          maskUnits='userSpaceOnUse'
          x={0}
          y={0}
          width={2}
          height={2}>
          <image href='/textures/fog-atlas.png' width={2} height={2} />
        </mask>
        {FOG_TEXTURE_VARIANTS.map((variant) => (
          <symbol
            id={`${textureId}-${variant}`}
            key={variant}
            viewBox={`${variant % 2} ${Math.floor(variant / 2)} 1 1`}
            preserveAspectRatio='none'
            overflow='hidden'>
            <rect
              x={variant % 2}
              y={Math.floor(variant / 2)}
              width={1}
              height={1}
              fill='var(--color-map-fog-cloud)'
              mask={`url(#${textureId}-atlas)`}
            />
          </symbol>
        ))}
        <pattern
          id={`${textureId}-clouds`}
          patternUnits='userSpaceOnUse'
          width={FOG_PATTERN_SIZE}
          height={FOG_PATTERN_SIZE}>
          {FOG_CLOUDS.map((cloud, index) => (
            <use
              key={index}
              href={`#${textureId}-${cloud.variant}`}
              x={cloud.x}
              y={cloud.y}
              width={FOG_CLOUD_SIZE}
              height={FOG_CLOUD_SIZE}
            />
          ))}
        </pattern>
      </defs>
      <g opacity={canManage ? 0.7 : 1} className='isolate'>
        <path
          d={fogPath}
          fill='var(--color-map-fog)'
          shapeRendering='crispEdges'
          style={{ pointerEvents: canManage ? 'none' : 'visiblePainted' }}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        />
        <path
          d={fogPath}
          fill={`url(#${textureId}-clouds)`}
          opacity={0.8}
          className='pointer-events-none mix-blend-screen'
          shapeRendering='crispEdges'
        />
      </g>
      {canManage ? (
        <>
          <path
            d={draftPath}
            fill='var(--color-map-fog-draft)'
            fillOpacity={0.2}
            stroke='var(--color-map-fog-draft)'
            strokeOpacity={0.5}
            strokeWidth={0.015}
          />
          <path
            d={highlightPath}
            fill='var(--color-map-fog-draft)'
            fillOpacity={0.18}
          />
          <path
            d={highlightOutline}
            fill='none'
            stroke='var(--color-map-fog-draft)'
            strokeWidth={2}
            vectorEffect='non-scaling-stroke'
          />
          {hover && (painting || !!highlight) ? (
            <g>
              <rect
                x={hover.x + 0.025}
                y={hover.y + 0.025}
                width={0.95}
                height={0.95}
                fill={hoverColor}
                fillOpacity={painting && changesTile ? 0.3 : 0.12}
                stroke={hoverColor}
                strokeWidth={2}
                vectorEffect='non-scaling-stroke'
                strokeDasharray={painting && !changesTile ? '3 3' : undefined}
              />
              {painting ? (
                <path
                  d={hoverIconPath(hover, tool, inDraft)}
                  fill='none'
                  stroke={hoverColor}
                  strokeWidth={2}
                  vectorEffect='non-scaling-stroke'
                  strokeLinecap='round'
                />
              ) : null}
            </g>
          ) : null}
        </>
      ) : null}
    </svg>
  );
}
