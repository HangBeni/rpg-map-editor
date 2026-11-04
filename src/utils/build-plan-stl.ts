import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BoxGeometry, Mesh, MeshLambertMaterial } from 'three';
import type { BufferGeometry } from 'three';

import type { BuildPiece, BuildRegion } from '@/db/schemas/map-build-plan/validation';
import { getBuildBoundary, getBuildRegionColor } from '@/utils/bill-of-materials';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';

import {
  loadModelGeometry,
  pieceMatrix,
  MAX_TOTAL_TRIANGLES,
} from './build-plan-models';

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
 * Computes the plan origin (min corner) from the map and included regions.
 * Pieces are positioned relative to this origin but do not shift it.
 */
export function getPlanOrigin(regions: BuildRegion[], map: MapBounds) {
  const included = regions.filter((r) => r.disposition === 'included');
  const minX = Math.min(map.minX, ...included.map((r) => r.x));
  const minY = Math.min(map.minY, ...included.map((r) => r.y));
  return { minX, minY };
}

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
  const { minX, minY } = getPlanOrigin(regions, map);
  const included = regions.filter((region) => region.disposition === 'included');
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

/**
 * Builds a binary STL blob of the included build regions and placed model
 * pieces for 3D printing. Fetches and normalizes each referenced model.
 */
export async function buildPlanStlBlob(
  regions: BuildRegion[],
  map: MapBounds,
  scale: number | null,
  { baseplate = true }: { baseplate?: boolean } = {},
  pieces: BuildPiece[] = [],
  modelAssets: Record<string, ModelAssetInfo> = {}
): Promise<Blob> {
  const cell = scale && scale > 0 ? scale : DEFAULT_CELL_SIZE_MM;
  const { minX, minY } = getPlanOrigin(regions, map);
  const geometry = buildPlanGeometry(regions, map, scale, { baseplate });
  const meshes = [
    ...geometry.regionMeshes.map(({ mesh }) => mesh),
    ...(geometry.baseplateMesh ? [geometry.baseplateMesh] : []),
  ];
  const pieceGeometries: BufferGeometry[] = [];
  let totalTriangles = 0;
  for (const piece of pieces) {
    const asset = modelAssets[piece.assetId];
    if (!asset) continue;
    const model = await loadModelGeometry(asset);
    if (!model) continue;
    if (totalTriangles + model.triangles > MAX_TOTAL_TRIANGLES) continue;
    totalTriangles += model.triangles;
    const pieceGeometry = model.geometry.clone();
    pieceGeometry.applyMatrix4(pieceMatrix(piece, cell, { x: minX, y: minY }));
    pieceGeometries.push(pieceGeometry);
    model.dispose();
  }
  let data: BlobPart;
  const allGeometries = [
    ...meshes.map((mesh) => mesh.geometry),
    ...pieceGeometries,
  ];
  if (allGeometries.length) {
    const merged = mergeGeometries(allGeometries)!;
    data = new STLExporter().parse(new Mesh(merged), {
      binary: true,
    }) as unknown as BlobPart;
    merged.dispose();
  } else data = new ArrayBuffer(84);
  pieceGeometries.forEach((g) => g.dispose());
  geometry.dispose();
  return new Blob([data], { type: 'model/stl' });
}
