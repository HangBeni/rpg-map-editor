import { useMemo } from 'react';

import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import {
  getBuildBoundary,
  getBuildRegionColor,
} from '@/utils/bill-of-materials';
import type { ModelPlacementGroup } from '@/utils/build-region-groups';

function RegionFootprint({ region }: { region: BuildRegion }) {
  const paths = useMemo(() => {
    if (region.shape !== 'outline' && region.shape !== 'area') return null;
    return {
      fill: region.cells
        .map((cell) => {
          const [x, y] = cell.split(':').map(Number);
          return `M${x} ${y}h1v1h-1Z`;
        })
        .join(' '),
      boundary: getBuildBoundary(region.cells)
        .map((edge) => `M${edge.x} ${edge.y}${edge.horizontal ? 'h1' : 'v1'}`)
        .join(' '),
    };
  }, [region]);
  if (!paths)
    return (
      <rect
        x={region.x}
        y={region.y}
        width={region.width}
        height={region.length}
        vectorEffect='non-scaling-stroke'
      />
    );
  return (
    <>
      <path d={paths.fill} stroke='none' />
      <path d={paths.boundary} fill='none' vectorEffect='non-scaling-stroke' />
    </>
  );
}

/** A schematic illustration; the adjacent dimensions specify the real size. */
export function BuildPieceIllustration({
  region,
  scale,
  label,
}: {
  region: BuildRegion;
  scale: number | null;
  label: string;
}) {
  const color = getBuildRegionColor(region.id);
  if (region.shape === 'outline' || region.shape === 'area') {
    const padding = Math.max(region.width, region.length) * 0.12;
    return (
      <svg
        width='80'
        height='64'
        viewBox={`${region.x - padding} ${region.y - padding} ${region.width + padding * 2} ${region.length + padding * 2}`}
        role='img'
        aria-label={label}
        style={{ flexShrink: 0 }}>
        <g fill={color} fillOpacity={0.14} stroke={color} strokeWidth={2}>
          <RegionFootprint region={region} />
        </g>
      </svg>
    );
  }
  const width =
    70 *
    Math.max(0.2, Math.min(0.8, region.width / (region.width + region.length)));
  const depth = 70 - width;
  const height =
    region.shape === 'flat'
      ? 3
      : scale && region.height
        ? Math.max(8, Math.min(24, (region.height / scale) * 10))
        : 18;
  const a: [number, number] = [8, 27],
    b: [number, number] = [8 + width, 27 - width * 0.4],
    c: [number, number] = [78, 27 + (depth - width) * 0.4],
    d: [number, number] = [8 + depth, 27 + depth * 0.4];
  const points = (...vertices: [number, number][]) =>
    vertices.map((point) => point.join(',')).join(' ');
  return (
    <svg
      width='80'
      height='64'
      viewBox='0 0 88 78'
      role='img'
      aria-label={label}
      style={{ flexShrink: 0 }}>
      <g stroke={color} strokeWidth={1.5} fill={color}>
        <polygon points={points(a, b, c, d)} fillOpacity={0.08} />
        <polygon
          points={points(a, d, [d[0], d[1] + height], [a[0], a[1] + height])}
          fillOpacity={0.22}
        />
        <polygon
          points={points(d, c, [c[0], c[1] + height], [d[0], d[1] + height])}
          fillOpacity={0.38}
        />
      </g>
    </svg>
  );
}

export function BuildPlacementGuide({
  map,
  regions,
  models,
  partCodes,
  label,
  gridLabel,
  widthLabel,
  heightLabel,
}: {
  map: Pick<MapWithChunks, 'minX' | 'minY' | 'width' | 'height'>;
  regions: BuildRegion[];
  models: ModelPlacementGroup[];
  partCodes: Map<string, string>;
  label: string;
  gridLabel: (step: number) => string;
  widthLabel: string;
  heightLabel: string;
}) {
  const placements = models.flatMap(({ code, placements }) =>
    placements.map((piece) => ({ ...piece, code }))
  );
  const footprints = [...regions, ...placements];
  const minX = Math.min(map.minX, ...footprints.map((region) => region.x));
  const minY = Math.min(map.minY, ...footprints.map((region) => region.y));
  const width =
    Math.max(
      map.minX + map.width,
      ...footprints.map((region) => region.x + region.width)
    ) - minX;
  const length =
    Math.max(
      map.minY + map.height,
      ...footprints.map((region) => region.y + region.length)
    ) - minY;
  const step = Math.max(1, Math.ceil(Math.max(width, length) / 50));
  const fontSize = Math.max(width / 100, length / 65);
  const padding = fontSize * 3;
  return (
    <figure className='placement-guide'>
      <svg
        viewBox={`${minX - padding} ${minY - padding} ${width + padding * 2} ${length + padding * 2}`}
        role='img'
        aria-label={label}>
        <defs>
          <pattern
            id='bom-placement-grid'
            x={minX}
            y={minY}
            width={step}
            height={step}
            patternUnits='userSpaceOnUse'>
            <path
              d={`M${step} 0H0V${step}`}
              fill='none'
              stroke='#d1d5db'
              strokeWidth={0.5}
              vectorEffect='non-scaling-stroke'
            />
          </pattern>
        </defs>
        <rect
          x={minX}
          y={minY}
          width={width}
          height={length}
          fill='url(#bom-placement-grid)'
          stroke='#64748b'
          strokeWidth={1}
          vectorEffect='non-scaling-stroke'
        />
        <rect
          x={map.minX}
          y={map.minY}
          width={map.width}
          height={map.height}
          fill='none'
          stroke='#334155'
          strokeWidth={1.5}
          vectorEffect='non-scaling-stroke'
        />
        <text
          x={map.minX + map.width / 2}
          y={map.minY - fontSize}
          fontSize={fontSize}
          textAnchor='middle'
          fill='#334155'>
          {widthLabel}
        </text>
        <text
          x={map.minX - fontSize}
          y={map.minY + map.height / 2}
          transform={`rotate(-90 ${map.minX - fontSize} ${map.minY + map.height / 2})`}
          fontSize={fontSize}
          textAnchor='middle'
          fill='#334155'>
          {heightLabel}
        </text>
        {regions.map((region) => (
          <g
            key={region.id}
            fill={getBuildRegionColor(region.id)}
            fillOpacity={0.12}
            stroke={getBuildRegionColor(region.id)}
            strokeWidth={2}>
            <title>{region.name}</title>
            <RegionFootprint region={region} />
          </g>
        ))}
        {placements.map((piece) => (
          <rect
            key={piece.id}
            x={piece.x}
            y={piece.y}
            width={piece.width}
            height={piece.length}
            fill='#7c3aed'
            fillOpacity={0.16}
            stroke='#7c3aed'
            strokeWidth={1.5}
            strokeDasharray='4 2'
            vectorEffect='non-scaling-stroke'>
            <title>{piece.name}</title>
          </rect>
        ))}
        {regions.map((region) => {
          const usesCells =
            region.shape === 'outline' || region.shape === 'area';
          const centerX = region.x + region.width / 2,
            centerY = region.y + region.length / 2;
          // Keep labels on an occupied cell, including concave outlines and rings.
          const anchor = usesCells
            ? region.cells.reduce<{
                x: number;
                y: number;
                distance: number;
              } | null>((closest, cell) => {
                const [x, y] = cell.split(':').map(Number);
                const distance =
                  (x! + 0.5 - centerX) ** 2 + (y! + 0.5 - centerY) ** 2;
                return !closest || distance < closest.distance
                  ? { x: x! + 0.5, y: y! + 0.5, distance }
                  : closest;
              }, null)
            : null;
          return (
            <text
              key={region.id}
              x={anchor?.x ?? centerX}
              y={anchor?.y ?? centerY}
              textAnchor='middle'
              dominantBaseline='central'
              fontSize={fontSize}
              fontFamily='system-ui, sans-serif'
              fontWeight={700}
              fill='#111827'
              stroke='white'
              strokeWidth={fontSize * 0.25}
              paintOrder='stroke'>
              {partCodes.get(region.id)}
            </text>
          );
        })}
        {placements.map((piece) => {
          const size = Math.min(
            fontSize,
            piece.width / (piece.code.length * 0.72),
            piece.length * 0.55
          );
          return (
            <text
              key={piece.id}
              x={piece.x + piece.width / 2}
              y={piece.y + size * 0.6}
              textAnchor='middle'
              dominantBaseline='central'
              fontSize={size}
              fontWeight={700}
              fill='#5b21b6'
              stroke='white'
              strokeWidth={size * 0.25}
              paintOrder='stroke'>
              {piece.code}
            </text>
          );
        })}
      </svg>
      <figcaption>{gridLabel(step)}</figcaption>
    </figure>
  );
}
