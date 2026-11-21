import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';

import { computeBom } from './bill-of-materials';
import {
  DRAW_SIZE,
  type BomFilters,
  type SearchPart,
} from './schemas/bom-search';

type Point = [number, number];
type Footprint = {
  width: number;
  length: number;
  centerX: number;
  centerY: number;
  cells?: Point[];
};
type Mask = Footprint & { cells: Point[] };
const MIN_OVERLAP = 0.65;

function normalize(cells: Point[]): Mask {
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  return {
    centerX: xs.reduce((sum, x) => sum + x, 0) / cells.length - left + 0.5,
    centerY: ys.reduce((sum, y) => sum + y, 0) / cells.length - top + 0.5,
    cells: cells.map(([x, y]) => [x - left, y - top]),
    width: Math.max(...xs) - left + 1,
    length: Math.max(...ys) - top + 1,
  };
}

function rotations(part: SearchPart) {
  const cells: Point[] = [];
  for (const [y, row] of (part.drawing ?? []).entries()) {
    for (let x = 0; x < DRAW_SIZE; x++) if (row & (1 << x)) cells.push([x, y]);
  }
  if (!cells.length) return [];
  const masks = [normalize(cells)];
  for (let i = 1; i < 4; i++)
    masks.push(normalize(masks[i - 1]!.cells.map(([x, y]) => [-y, x])));
  return masks.map((mask) => ({
    ...mask,
    occupied: new Set(mask.cells.map(([x, y]) => y * mask.width + x)),
  }));
}

function hasIrregularBoundary(mask: Footprint) {
  return !!mask.cells && mask.cells.length < mask.width * mask.length;
}

function footprintOverlap(
  drawing: ReturnType<typeof rotations>[number],
  target: Footprint,
  alignment: 'bounds' | 'occupied'
) {
  const count = target.cells?.length ?? target.width * target.length;
  // A thin tip can dominate the bounds. The fallback aligns the centers of mass
  // and scales both occupied areas equally, preserving proportions and holes.
  const byArea = alignment === 'occupied';
  const drawStep = byArea ? 1 : 2 * Math.max(target.width, target.length);
  const targetStep = byArea
    ? Math.sqrt(drawing.cells.length / count)
    : 2 * Math.max(drawing.width, drawing.length);
  const dx = byArea
    ? drawing.centerX - target.centerX * targetStep
    : (drawing.width * drawStep - target.width * targetStep) / 2;
  const dy = byArea
    ? drawing.centerY - target.centerY * targetStep
    : (drawing.length * drawStep - target.length * targetStep) / 2;
  function intersect(x: number, y: number, width: number, length: number) {
    const left = dx + x * targetStep,
      top = dy + y * targetStep;
    const right = left + width * targetStep,
      bottom = top + length * targetStep;
    let area = 0;
    for (
      let j = Math.max(0, Math.floor(top / drawStep));
      j < Math.min(drawing.length, Math.ceil(bottom / drawStep));
      j++
    ) {
      for (
        let i = Math.max(0, Math.floor(left / drawStep));
        i < Math.min(drawing.width, Math.ceil(right / drawStep));
        i++
      ) {
        if (drawing.occupied.has(j * drawing.width + i))
          area +=
            (Math.min(right, (i + 1) * drawStep) -
              Math.max(left, i * drawStep)) *
            (Math.min(bottom, (j + 1) * drawStep) -
              Math.max(top, j * drawStep));
      }
    }
    return area;
  }
  const intersection = target.cells
    ? target.cells.reduce((sum, [x, y]) => sum + intersect(x, y, 1, 1), 0)
    : intersect(0, 0, target.width, target.length);
  const drawArea = drawing.cells.length * drawStep ** 2;
  const targetArea = count * targetStep ** 2;
  // With equal occupied areas this fraction measures coverage of both shapes.
  return byArea
    ? Math.min(1, intersection / Math.max(drawArea, targetArea))
    : intersection / (drawArea + targetArea - intersection);
}

// Augmenting paths let a flexible input give up a slot to a more restricted one.
function allocate(parts: SearchPart[], edges: number[][], required: number[]) {
  const used = required.map(() => new Map<number, number>());
  const available = required.map(() => 0);
  function place(
    input: number,
    visited: Set<number>,
    visitedLines: Set<number>
  ): boolean {
    if (visited.has(input)) return false;
    visited.add(input);
    for (const line of edges[input]!) {
      if (visitedLines.has(line)) continue;
      visitedLines.add(line);
      const owners = used[line]!;
      if (available[line]! < required[line]!) available[line]!++;
      else {
        const previous = [...owners.keys()].find((owner) =>
          place(owner, visited, visitedLines)
        );
        if (previous === undefined) continue;
        const left = owners.get(previous)! - 1;
        if (left) owners.set(previous, left);
        else owners.delete(previous);
      }
      owners.set(input, (owners.get(input) ?? 0) + 1);
      return true;
    }
    return false;
  }
  const extras = required.map(() => 0);
  parts.forEach((part, i) => {
    const first = edges[i]![0];
    if (first === undefined) return;
    let left = part.quantity;
    while (left && place(i, new Set(), new Set())) left--;
    extras[first]! += left;
  });
  return available.map((n, i) => n + extras[i]!);
}

export function prepareBomSearch({
  parts,
  mode,
}: Pick<BomFilters, 'parts' | 'mode'>) {
  const drawings = parts.map(rotations);
  return (regions: BuildRegion[], scale: number | null) => {
    const bom = computeBom(regions);
    const byId = new Map(regions.map((r) => [r.id, r]));
    const edges = parts.map(() => [] as number[]);
    const rows = bom.lines.map((line, index) => {
      const region = byId.get(line.sources[0]!.regionId)!;
      const width = region.width,
        length = region.length;
      let target: Footprint | undefined;
      const matches: {
        input: number;
        shape: SearchPart['shape'];
        overlap: number | null;
      }[] = [];
      parts.forEach((part, i) => {
        const masks = drawings[i]!;
        if (
          part.shape !== region.shape &&
          (part.shape === 'box' || region.shape === 'box')
        )
          return;
        if ((mode === 'full' || !masks.length) && part.shape !== region.shape) {
          if (
            part.shape === 'flat' &&
            region.shape === 'area' &&
            line.occupiedCells !== width * length
          )
            return;
          if (part.shape === 'area' && region.shape === 'flat') {
            const drawing = drawings[i]![0];
            if (
              !drawing ||
              drawing.cells.length !== drawing.width * drawing.length
            )
              return;
          }
        }
        let overlap: number | null = null;
        if (masks.length) {
          target ??=
            region.shape === 'area' || region.shape === 'outline'
              ? normalize(
                  region.cells.map(
                    (cell) => cell.split(':').map(Number) as Point
                  )
                )
              : { width, length, centerX: width / 2, centerY: length / 2 };
          overlap = Math.max(
            ...masks.map((mask) => footprintOverlap(mask, target!, 'bounds'))
          );
          if (
            overlap < 1 &&
            (hasIrregularBoundary(target) || hasIrregularBoundary(masks[0]!))
          ) {
            overlap = Math.max(
              overlap,
              ...masks.map((mask) =>
                footprintOverlap(mask, target!, 'occupied')
              )
            );
          }
          if (overlap < MIN_OVERLAP) return;
        }
        edges[i]!.push(index);
        matches.push({ input: i, shape: part.shape, overlap });
      });
      return {
        code: line.code,
        region,
        shape: line.shape,
        width,
        length,
        height: line.height,
        quantity: line.quantity,
        matches,
      };
    });
    const matched = rows.filter((row) => row.matches.length).length;
    if (
      parts.length &&
      (!matched || (mode === 'full' && matched !== rows.length))
    )
      return null;
    const allocated = allocate(
      parts,
      edges,
      rows.map((r) => r.quantity)
    );
    const covered = allocated.reduce(
      (sum, n, i) => sum + Math.min(n, rows[i]!.quantity),
      0
    );
    const lineCoverage = rows.length ? matched / rows.length : 0;
    return {
      scale,
      score: parts.length ? 50 * (lineCoverage + covered / bom.parts) : null,
      lineCoverage,
      matched,
      covered,
      required: bom.parts,
      lines: rows.map((row, i) => ({ ...row, available: allocated[i]! })),
    };
  };
}
