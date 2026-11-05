import {
  BufferGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';

export const MAX_TRIANGLES_PER_MODEL = 100_000;
export const MAX_TOTAL_TRIANGLES = 500_000;

export type ModelGeometry = {
  geometry: BufferGeometry;
  materials: Material[];
  triangles: number;
  dispose(): void;
};

/**
 * Fetch and parse a GLB or STL model, then normalize it: centered at the
 * origin, sitting on y=0, scaled so its max footprint is 1 (unit cell).
 * Keeps only position and normal (triangulated); drops the model if it
 * exceeds the per-model triangle cap.
 */
export async function loadModelGeometry(
  asset: ModelAssetInfo
): Promise<ModelGeometry | null> {
  const response = await fetch(asset.url);
  if (!response.ok) return null;
  const buffer = await response.arrayBuffer();
  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  if (asset.mimeType === 'model/gltf-binary' || asset.url.endsWith('.glb')) {
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
    for (const scene of gltf.scenes) {
      scene.updateMatrixWorld(true);
      scene.traverse((node) => {
        if (node instanceof Mesh && node.geometry) {
          // Nodes can share geometry, so bake each transform into its own copy.
          geometries.push(node.geometry.clone().applyMatrix4(node.matrixWorld));
          if (node.material) {
            const mats = Array.isArray(node.material)
              ? node.material
              : [node.material];
            materials.push(...mats);
          }
        }
      });
    }
  } else if (asset.mimeType === 'model/stl' || asset.url.endsWith('.stl')) {
    geometries.push(new STLLoader().parse(buffer));
  }
  if (!geometries.length) return null;
  const stripped = geometries
    .map(stripToPositionNormal)
    .filter((g) => g.getAttribute('position')?.count);
  if (!stripped.length) {
    materials.forEach((m) => m.dispose());
    return null;
  }
  const merged = mergeGeometries(stripped, false);
  if (!merged) {
    stripped.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    return null;
  }
  for (const g of stripped) if (g !== merged) g.dispose();
  const positionCount = merged.getAttribute('position')?.count ?? 0;
  const triangles = positionCount / 3;
  if (!triangles || triangles > MAX_TRIANGLES_PER_MODEL) {
    merged.dispose();
    materials.forEach((m) => m.dispose());
    return null;
  }
  normalizeToCell(merged, asset.fillsX, asset.fillsY);
  return {
    geometry: merged,
    materials,
    triangles,
    dispose: () => {
      merged.dispose();
      materials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Computes the transform matrix for a placed piece: positioned at the center
 * of its width×length footprint, rotated around Y, and scaled to fit the
 * footprint while keeping the model's aspect ratio. Map x -> three.js x,
 * map y -> three.js z, Y-up.
 */
export function pieceMatrix(
  piece: BuildPiece,
  cellSize: number,
  origin: { x: number; y: number }
): Matrix4 {
  const position = new Vector3(
    (piece.x + piece.width / 2 - origin.x) * cellSize,
    0,
    (piece.y + piece.length / 2 - origin.y) * cellSize
  );
  const quaternion = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0),
    (piece.rotation * Math.PI) / 180
  );
  // The model is normalized to 1×1 footprint, so scale by the limiting
  // dimension of the target footprint to keep the aspect ratio.
  const s = Math.min(piece.width, piece.length) * cellSize * piece.scale;
  return new Matrix4().compose(position, quaternion, new Vector3(s, s, s));
}

export function groupBuildPieces(pieces: BuildPiece[]) {
  const groups = new Map<
    string,
    { key: string; size: number; count: number; piece: BuildPiece }
  >();
  for (const piece of pieces) {
    const size = Math.min(piece.width, piece.length) * piece.scale;
    const key = `${piece.assetId}:${size}:${piece.fillsX}:${piece.fillsY}`;
    const existing = groups.get(key);
    if (existing) existing.count++;
    else groups.set(key, { key, size, count: 1, piece });
  }
  return [...groups.values()];
}

function stripToPositionNormal(source: BufferGeometry): BufferGeometry {
  const nonIndexed = source.index ? source.toNonIndexed() : source;
  if (nonIndexed !== source) source.dispose();
  if (!nonIndexed.getAttribute('position')) {
    nonIndexed.dispose();
    return new BufferGeometry();
  }
  if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals();
  for (const name of Object.keys(nonIndexed.attributes)) {
    if (name !== 'position' && name !== 'normal')
      nonIndexed.deleteAttribute(name);
  }
  return nonIndexed;
}

function normalizeToCell(
  geometry: BufferGeometry,
  fillsX: boolean,
  fillsY: boolean
) {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  const size = box.getSize(new Vector3());
  const footprint = Math.max(size.x, size.z) || 1;
  // X: stretch to 1 if fillsX, else uniform scale.
  // Z (map Y): stretch to 1 if fillsY, else uniform scale.
  // Y (height): always uniform to keep height proportional.
  const sx = fillsX ? 1 / (size.x || 1) : 1 / footprint;
  const sz = fillsY ? 1 / (size.z || 1) : 1 / footprint;
  geometry.scale(sx, 1 / footprint, sz);
  geometry.computeBoundingBox();
  const box2 = geometry.boundingBox!;
  const center2 = box2.getCenter(new Vector3());
  geometry.translate(-center2.x, -box2.min.y, -center2.z);
}
