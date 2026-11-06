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

import type { ModelAssetInfo } from '@/db/schemas/asset/validation';
import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';

export const MAX_TRIANGLES_PER_MODEL = 100_000;
export const MAX_TOTAL_TRIANGLES = 500_000;

export type ModelGeometry = {
  geometry: BufferGeometry;
  materials: Material[];
  triangles: number;
  dispose(): void;
};

/**
 * Load a GLB/STL centered on X/Z with its base at Y=0. The longest footprint
 * axis becomes one cell; fill flags stretch their axes to one cell independently.
 * Returns null for unsupported/empty/over-budget geometry or HTTP failures;
 * network and parser errors propagate. Callers must dispose a returned model.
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
 * Place normalized geometry at the footprint center using its shorter side
 * and the piece scale. Map X/Y become Three.js X/Z; height is Y-up.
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
  // Fill flags affect the footprint only; height keeps the uniform scale.
  const sx = fillsX ? 1 / (size.x || 1) : 1 / footprint;
  const sz = fillsY ? 1 / (size.z || 1) : 1 / footprint;
  geometry.scale(sx, 1 / footprint, sz);
  geometry.computeBoundingBox();
  const box2 = geometry.boundingBox!;
  const center2 = box2.getCenter(new Vector3());
  geometry.translate(-center2.x, -box2.min.y, -center2.z);
}
