import type { I18n } from '@lingui/core';
import { msg } from '@lingui/core/macro';

import type {
  BuildPiece,
  BuildRegion,
} from '@/db/schemas/map-build-plan/validation';

export const shapes = ['box', 'flat', 'area', 'outline'] as const;

export type Plan = {
  version: number;
  scale: number | null;
  regions: BuildRegion[];
  pieces: BuildPiece[];
};

export type BuildRegionMeasurements = {
  cells: number;
  perimeter: number;
  boundary: number | null;
  boundaryLength: number | null;
  width: number | null;
  length: number | null;
  area: number | null;
  volume: number | null;
};

export function calculateBuildRegion(
  region: BuildRegion,
  scale: number | null
): BuildRegionMeasurements {
  const area = ['outline', 'area'].includes(region.shape)
    ? new Set(region.cells).size
    : region.width * region.length;
  const perimeter = ['outline', 'area'].includes(region.shape)
    ? getBuildBoundary(region.cells).length
    : 2 * (region.width + region.length);
  const boundary = region.shape === 'area' ? perimeter : null;
  return {
    cells: area,
    perimeter,
    boundary,
    boundaryLength:
      boundary === null || scale === null ? null : boundary * scale,
    width: scale === null ? null : region.width * scale,
    length: scale === null ? null : region.length * scale,
    area: scale === null ? null : area * scale * scale,
    volume:
      scale === null || region.height === null || region.shape !== 'box'
        ? null
        : area * scale * scale * region.height,
  };
}

export type BomLine = {
  key: string;
  code: string;
  shape: BuildRegion['shape'];
  width: number;
  length: number | null;
  height: number | null;
  occupiedCells: number;
  perimeter: number;
  quantity: number;
  recommended: number;
  sources: { regionId: string; quantity: number }[];
};

/** Names and map positions do not change a region's physical parameters. */
export function getBuildRegionGroupKey(region: BuildRegion) {
  const footprint =
    region.shape === 'area' || region.shape === 'outline'
      ? [...new Set(region.cells)]
          .map((cell) => {
            const [x, y] = cell.split(':').map(Number);
            return `${x! - region.x}:${y! - region.y}`;
          })
          .sort()
          .join(',')
      : '';
  return JSON.stringify([
    region.width,
    region.length,
    region.shape,
    region.shape === 'box' ? region.height : null,
    footprint,
  ]);
}

/** Each included region contributes one piece. Heights are stored in millimetres. */
export function computeBom(
  regions: BuildRegion[],
  { sparePercent = 0 }: { sparePercent?: number } = {}
) {
  const groups = new Map<string, BomLine>();
  let regionCount = 0;
  let footprintCells = 0;
  let boundaryPieces = 0;
  for (const region of regions) {
    if (region.disposition !== 'included') continue;
    const measurements = calculateBuildRegion(region, null);
    if (!measurements.cells) continue;
    const height = region.shape === 'box' ? region.height : null;
    const width = region.width;
    const length = region.length;
    const key = getBuildRegionGroupKey(region);
    const quantity = 1;
    const line = groups.get(key) ?? {
      key,
      code: '',
      shape: region.shape,
      width,
      length,
      height,
      occupiedCells: measurements.cells,
      perimeter: measurements.perimeter,
      quantity: 0,
      recommended: 0,
      sources: [],
    };
    line.quantity += quantity;
    line.recommended = Math.ceil((line.quantity * (100 + sparePercent)) / 100);
    line.sources.push({ regionId: region.id, quantity });
    groups.set(key, line);
    regionCount++;
    footprintCells += measurements.cells;
    boundaryPieces += measurements.boundary ?? 0;
  }
  const lines = [...groups.values()].sort(
    (a, b) => shapes.indexOf(a.shape) - shapes.indexOf(b.shape)
  );
  lines.forEach((line, index) => {
    line.code = `P${index + 1}`;
  });
  return {
    lines,
    regionCount,
    footprintCells,
    boundaryPieces,
    parts: lines.reduce((total, line) => total + line.quantity, 0),
    recommended: lines.reduce((total, line) => total + line.recommended, 0),
  };
}

export function getBuildRegionColor(id: string) {
  const colors = [
    '#0284c7',
    '#d97706',
    '#7c3aed',
    '#059669',
    '#e11d48',
    '#0891b2',
  ];
  let hash = 0;
  for (const character of id) hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return colors[(hash >>> 0) % colors.length]!;
}

/** Detect real occupied-cell overlaps without expanding large rectangles. */
export function getOverlappingBuildRegions(regions: BuildRegion[]) {
  const included = regions
    .filter((region) => region.disposition === 'included')
    .map((region) => ({
      region,
      cells:
        region.shape === 'outline' || region.shape === 'area'
          ? new Set(region.cells)
          : null,
    }))
    .sort((a, b) => a.region.x - b.region.x);
  const overlapping = new Set<string>();
  const contains = (region: BuildRegion, x: number, y: number) =>
    x >= region.x &&
    x < region.x + region.width &&
    y >= region.y &&
    y < region.y + region.length;
  for (let i = 0; i < included.length; i++) {
    const a = included[i]!;
    for (let j = i + 1; j < included.length; j++) {
      const b = included[j]!;
      if (b.region.x >= a.region.x + a.region.width) break;
      if (
        (overlapping.has(a.region.id) && overlapping.has(b.region.id)) ||
        a.region.y >= b.region.y + b.region.length ||
        b.region.y >= a.region.y + a.region.length
      )
        continue;
      const mask = a.cells ? a : b;
      const other = a.cells ? b : a;
      const overlaps =
        !mask.cells ||
        [...mask.cells].some((cell) => {
          if (other.cells) return other.cells.has(cell);
          const [x, y] = cell.split(':').map(Number);
          return contains(other.region, x!, y!);
        });
      if (overlaps) {
        overlapping.add(a.region.id);
        overlapping.add(b.region.id);
      }
    }
  }
  return overlapping;
}

/** Exposed unit edges only: shared internal edges never become building pieces. */
export function getBuildBoundary(cells: string[]) {
  const occupied = new Set(cells);
  const edges: { x: number; y: number; horizontal: boolean }[] = [];
  for (const cell of occupied) {
    const [x, y] = cell.split(':').map(Number);
    if (x === undefined || y === undefined) continue;
    if (!occupied.has(`${x}:${y - 1}`)) edges.push({ x, y, horizontal: true });
    if (!occupied.has(`${x}:${y + 1}`))
      edges.push({ x, y: y + 1, horizontal: true });
    if (!occupied.has(`${x - 1}:${y}`)) edges.push({ x, y, horizontal: false });
    if (!occupied.has(`${x + 1}:${y}`))
      edges.push({ x: x + 1, y, horizontal: false });
  }
  return edges;
}

export function formatNumber(value: number, i18n: I18n) {
  return new Intl.NumberFormat(i18n.locale, {
    maximumFractionDigits: 2,
  }).format(value);
}

export function getShapeLabel(shape: BuildRegion['shape'], i18n: I18n) {
  return i18n.t(
    {
      box: msg`Box`,
      flat: msg`Flat panel`,
      area: msg`Area`,
      outline: msg`Outline`,
    }[shape]
  );
}

export function getPartLabel(shape: BuildRegion['shape'], i18n: I18n) {
  return getShapeLabel(shape, i18n);
}

export function getBomLineDimensions(
  line: BomLine,
  scale: number | null,
  i18n: I18n
) {
  const cells =
    line.length === null
      ? i18n.t(msg`1 cell edge`)
      : line.shape === 'outline'
        ? i18n.t(
            msg`Bounds: ${line.width} × ${line.length} cells (${line.occupiedCells} occupied)`
          )
        : `${line.width} × ${line.length} ${i18n.t(msg`cells`)}`;
  const cm =
    scale === null
      ? ''
      : line.length === null
        ? formatBuildLength(scale, i18n)
        : `${formatNumber((line.width * scale) / 10, i18n)} × ${formatNumber((line.length * scale) / 10, i18n)} cm`;
  const perimeter =
    line.shape === 'outline'
      ? scale === null
        ? i18n.t(msg`Perimeter: ${line.perimeter} cell edges`)
        : i18n.t(
            msg`Perimeter: ${formatNumber((line.perimeter * scale) / 10, i18n)} cm`
          )
      : '';
  const area =
    line.shape === 'area' && scale !== null
      ? formatBuildArea(line.occupiedCells * scale * scale, i18n)
      : '';
  return { cells, cm, perimeter, area };
}

export function getRegionNames(regions: BuildRegion[], i18n: I18n) {
  const counts = new Map<string, number>();
  return new Map(
    regions.map((candidate) => {
      const base = candidate.name.trim() || i18n.t(msg`Unnamed region`);
      const count = (counts.get(base) ?? 0) + 1;
      counts.set(base, count);
      return [candidate.id, count > 1 ? `${base} (${count})` : base];
    })
  );
}

export function getRegionSize(
  region: BuildRegion,
  measurement: BuildRegionMeasurements,
  scale: number | null,
  i18n: I18n
) {
  const size =
    scale === null
      ? `${region.width} × ${region.length} ${i18n.t(msg`cells`)}`
      : `${formatNumber((region.width * scale) / 10, i18n)} × ${formatNumber((region.length * scale) / 10, i18n)} cm`;
  if (region.shape === 'area') {
    const area =
      measurement.area === null
        ? ''
        : ` · ${formatBuildArea(measurement.area, i18n)}`;
    const boundary = `${formatNumber(measurement.boundary ?? 0, i18n)} ${i18n.t(msg`boundary edges`)}`;
    return `${size}${area} · ${boundary}${scale === null ? '' : ` · ${formatNumber(((measurement.boundary ?? 0) * scale) / 10, i18n)} cm`}`;
  }
  const occupied =
    region.shape === 'outline'
      ? ` · ${scale === null ? i18n.t(msg`Perimeter: ${measurement.perimeter} cell edges`) : i18n.t(msg`Perimeter: ${formatNumber((measurement.perimeter * scale) / 10, i18n)} cm`)}`
      : '';
  return `${size}${occupied}`;
}

export function getRegionWarnings(
  region: BuildRegion,
  options: { cells: number; overlapping: boolean },
  i18n: I18n
) {
  const issues: string[] = [];
  if (
    !region.name.trim() ||
    /^(region|régió|terület)\s+\d+$/i.test(region.name)
  )
    issues.push(i18n.t(msg`Name required`));
  if (options.cells <= 1) issues.push(i18n.t(msg`Small region`));
  if (
    region.disposition === 'included' &&
    region.shape === 'box' &&
    region.height === null
  )
    issues.push(i18n.t(msg`Set height`));
  if (options.overlapping) issues.push(i18n.t(msg`Overlapping regions`));
  return issues.join(' · ');
}

/** Callers enforce the shared 10,000-cell selection limit before expansion. */
export function getBuildRectangleCells(
  region: Pick<BuildRegion, 'x' | 'y' | 'width' | 'length'>
) {
  return Array.from(
    { length: region.width * region.length },
    (_, index) =>
      `${region.x + (index % region.width)}:${region.y + Math.floor(index / region.width)}`
  );
}

export function formatBuildLength(millimetres: number, i18n: I18n) {
  return `${formatNumber(millimetres / 10, i18n)} cm`;
}
export function formatBuildArea(squareMillimetres: number, i18n: I18n) {
  return `${formatNumber(squareMillimetres / 100, i18n)} cm²`;
}
