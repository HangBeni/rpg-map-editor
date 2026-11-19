import {
  BufferGeometry,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Quaternion,
  Texture,
  Vector3,
  type Material,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import type { ModelAssetInfo } from '@/db/schemas/asset/validation';
import type { BuildPiece } from '@/db/schemas/map-build-plan/validation';
import type { InventoryItem } from '@/trpc/routers/asset';

export const MAX_TRIANGLES_PER_MODEL = 100_000;
export const MAX_TOTAL_TRIANGLES = 500_000;

export type ModelGeometry = {
  geometry: BufferGeometry;
  material: Material;
  triangles: number;
  dispose(): void;
};

export function resolvePlanModelAssets(
  saved: Record<string, ModelAssetInfo>,
  pieces: BuildPiece[],
  inventory: InventoryItem[] | undefined
): Record<string, ModelAssetInfo> {
  const missing = new Set(
    pieces.map((piece) => piece.assetId).filter((id) => !saved[id])
  );
  if (!missing.size || !inventory) return saved;
  const assets = { ...saved };
  for (const item of inventory) {
    if (missing.has(item.id) && item.type === 'model' && item.previewUrl) {
      assets[item.id] = { ...item, url: item.previewUrl };
    }
  }
  return assets;
}

/**
 * Load a GLB/STL centered on X/Z with its base at Y=0. The longest footprint
 * axis becomes one cell; fill flags stretch their axes to one cell independently.
 * Returns null for unsupported/empty/over-budget geometry or HTTP failures;
 * network and parser errors propagate. Callers must dispose a returned model.
 */
export async function loadModelGeometry(
  asset: ModelAssetInfo,
  signal?: AbortSignal
): Promise<ModelGeometry | null> {
  const response = await fetch(asset.url, { signal });
  if (!response.ok) return null;
  const buffer = await response.arrayBuffer();
  const geometries: BufferGeometry[] = [];
  const materials = new Set<Material>();
  const path = asset.url.split(/[?#]/, 1)[0]?.toLowerCase();
  if (asset.mimeType === 'model/gltf-binary' || path?.endsWith('.glb')) {
    const gltf = await new GLTFLoader().parseAsync(buffer, '');
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      // Nodes can share geometry, so bake each transform into its own copy.
      geometries.push(node.geometry.clone().applyMatrix4(node.matrixWorld));
      for (const material of Array.isArray(node.material)
        ? node.material
        : [node.material]) {
        materials.add(material);
      }
    });
  } else if (asset.mimeType === 'model/stl' || path?.endsWith('.stl')) {
    geometries.push(new STLLoader().parse(buffer));
  }
  if (!geometries.length) return null;
  const stripped = geometries
    .map(stripToPositionNormal)
    .filter((g) => g.getAttribute('position')?.count);
  const triangles = stripped.reduce(
    (count, g) => count + g.getAttribute('position').count / 3,
    0
  );
  const merged =
    triangles && triangles <= MAX_TRIANGLES_PER_MODEL
      ? mergeGeometries(stripped, false)
      : null;
  for (const geometry of stripped) geometry.dispose();
  const dispose = () => {
    merged?.dispose();
    const textures = new Set<Texture>();
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value);
      }
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
  };
  if (!merged) {
    dispose();
    return null;
  }
  normalizeToCell(merged, asset.fillsX, asset.fillsY);
  const material =
    materials.values().next().value ??
    new MeshLambertMaterial({ color: 0x888888 });
  materials.add(material);
  return { geometry: merged, material, triangles, dispose };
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
  const center = box.getCenter(new Vector3());
  geometry.translate(-center.x, -box.min.y, -center.z);
  geometry.scale(sx, 1 / footprint, sz);
}
