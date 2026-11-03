import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxGeometry, Mesh, MeshLambertMaterial } from 'three';

import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import { getBuildBoundary, getBuildRegionColor } from '@/utils/bill-of-materials';

// D&D 5e standard grid: 1 cell = 1 inch = 25 mm
export const DEFAULT_CELL_SIZE_MM = 25;
const WALL_HEIGHT_MM = 5;
const PANEL_HEIGHT_MM = 3;
const OUTLINE_HEIGHT_MM = 10;
const BASEPLATE_HEIGHT_MM = 3;
const BASEPLATE_COLOR = '#9b8f9e';

type MapBounds = {
  minX: number;
  minY: number;
  width: number;
  height: number;
};

export type PlanGeometry = {
  /** One mesh per included region, colored with the region's BOM color. */
  regionMeshes: { region: BuildRegion; mesh: Mesh }[];
  baseplateMesh: Mesh | null;
  dispose(): void;
};

/**
 * Builds the printable geometry of the included build regions.
 * Map x -> x, map y -> z, height -> y (three.js is Y-up).
 * Overlapping regions are merged geometrically, not boolean-unioned.
 */
export function buildPlanGeometry(
  regions: BuildRegion[],
  map: MapBounds,
  scale: number | null,
  { baseplate = true }: { baseplate?: boolean } = {}
): PlanGeometry {
  const cell = scale && scale > 0 ? scale : DEFAULT_CELL_SIZE_MM;
  const included = regions.filter((region) => region.disposition === 'included');
  const minX = Math.min(map.minX, ...included.map((region) => region.x));
  const minY = Math.min(map.minY, ...included.map((region) => region.y));
  const maxX = Math.max(
    map.minX + map.width,
    ...included.map((region) => region.x + region.width)
  );
  const maxY = Math.max(
    map.minY + map.height,
    ...included.map((region) => region.y + region.length)
  );
  const addBox = (
    boxes: BoxGeometry[],
    x: number,
    y: number,
    width: number,
    length: number,
    height: number
  ) => {
    const geometry = new BoxGeometry(width * cell, height, length * cell);
    geometry.translate(
      (x + width / 2 - minX) * cell,
      height / 2,
      (y + length / 2 - minY) * cell
    );
    boxes.push(geometry);
  };
  const regionMeshes: { region: BuildRegion; mesh: Mesh }[] = [];
  for (const region of included) {
    const boxes: BoxGeometry[] = [];
    if (region.shape === 'box') {
      addBox(
        boxes,
        region.x,
        region.y,
        region.width,
        region.length,
        region.height ?? WALL_HEIGHT_MM
      );
    } else if (region.shape === 'flat') {
      addBox(boxes, region.x, region.y, region.width, region.length, PANEL_HEIGHT_MM);
    } else if (region.shape === 'area') {
      for (const key of new Set(region.cells)) {
        const [x, y] = key.split(':').map(Number);
        if (x === undefined || y === undefined) continue;
        addBox(boxes, x, y, 1, 1, PANEL_HEIGHT_MM);
      }
    } else {
      // One thin wall per boundary edge, centered on the cell boundary line.
      const t = 0.1;
      for (const edge of getBuildBoundary(region.cells)) {
        if (edge.horizontal)
          addBox(boxes, edge.x, edge.y - t / 2, 1, t, OUTLINE_HEIGHT_MM);
        else addBox(boxes, edge.x - t / 2, edge.y, t, 1, OUTLINE_HEIGHT_MM);
      }
    }
    if (!boxes.length) continue;
    const geometry = mergeGeometries(boxes) ?? boxes[0]!;
    boxes.forEach((box) => box.dispose());
    const material = new MeshLambertMaterial({
      color: getBuildRegionColor(region.id),
    });
    regionMeshes.push({ region, mesh: new Mesh(geometry, material) });
  }
  let baseplateMesh: Mesh | null = null;
  if (baseplate) {
    const width = maxX - minX;
    const length = maxY - minY;
    if (width > 0 && length > 0) {
      const geometry = new BoxGeometry(width * cell, BASEPLATE_HEIGHT_MM, length * cell);
      geometry.translate(
        (width / 2) * cell,
        BASEPLATE_HEIGHT_MM / 2,
        (length / 2) * cell
      );
      baseplateMesh = new Mesh(
        geometry,
        new MeshLambertMaterial({ color: BASEPLATE_COLOR })
      );
    }
  }
  const dispose = () => {
    for (const { mesh } of regionMeshes) {
      mesh.geometry.dispose();
      (mesh.material as MeshLambertMaterial).dispose();
    }
    if (baseplateMesh) {
      baseplateMesh.geometry.dispose();
      (baseplateMesh.material as MeshLambertMaterial).dispose();
    }
  };
  return { regionMeshes, baseplateMesh, dispose };
}

/** Builds a binary STL blob of the included build regions for 3D printing. */
export function buildPlanStlBlob(
  regions: BuildRegion[],
  map: MapBounds,
  scale: number | null,
  { baseplate = true }: { baseplate?: boolean } = {}
): Blob {
  const geometry = buildPlanGeometry(regions, map, scale, { baseplate });
  const meshes = [
    ...geometry.regionMeshes.map(({ mesh }) => mesh),
    ...(geometry.baseplateMesh ? [geometry.baseplateMesh] : []),
  ];
  let data: BlobPart;
  if (meshes.length) {
    const merged = mergeGeometries(meshes.map((mesh) => mesh.geometry))!;
    data = new STLExporter().parse(new Mesh(merged), { binary: true }) as unknown as BlobPart;
    merged.dispose();
  } else data = new ArrayBuffer(84);
  geometry.dispose();
  return new Blob([data], { type: 'model/stl' });
}
