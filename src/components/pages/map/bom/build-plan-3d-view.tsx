import { useEffect, useRef, useState } from 'react';
import {
  Box3,
  BoxGeometry,
  CanvasTexture,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  Mesh,
  MeshLambertMaterial,
  type PerspectiveCamera,
  type Material,
} from 'three';

import type {
  BuildPiece,
  BuildRegion,
} from '@/db/schemas/map-build-plan/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { useThreeScene } from '@/hooks/use-three-scene';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';
import {
  loadModelGeometry,
  pieceMatrix,
  MAX_TOTAL_TRIANGLES,
  type ModelGeometry,
} from '@/utils/build-plan-models';
import {
  buildPlanGeometry,
  getPlanOrigin,
  DEFAULT_CELL_SIZE_MM,
  type PlanGeometry,
} from '@/utils/build-plan-stl';

function makeLabelSprite(
  text: string,
  position: Vector3,
  width: number
): Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.font = '600 26px ui-sans-serif, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textWidth = Math.min(232, ctx.measureText(text).width + 20);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.fillRect(128 - textWidth / 2, 17, textWidth, 30);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 128, 33, 232);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const material = new SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new Sprite(material);
  sprite.scale.set(width, width / 4, 1);
  sprite.position.copy(position);
  sprite.renderOrder = 10;
  return sprite;
}

/**
 * Interactive 3D preview of the printable build plan.
 * Drag to orbit, scroll to zoom, right-drag to pan.
 */
export function BuildPlan3DView({
  map,
  regions,
  scale,
  baseplate,
  highlighted,
  selected,
  regionNames,
  pieces = [],
  modelAssets = {},
  focusPieceId = null,
}: {
  map: MapWithChunks;
  regions: BuildRegion[];
  scale: number | null;
  baseplate: boolean;
  highlighted: string[];
  selected: string | null;
  regionNames?: Map<string, string>;
  pieces?: BuildPiece[];
  modelAssets?: Record<string, ModelAssetInfo>;
  focusPieceId?: string | null;
}) {
  const geometryRef = useRef<PlanGeometry | null>(null);
  const cameraInitialized = useRef<PerspectiveCamera | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const { containerRef, getView, invalidate, contextLost, setContextLost } =
    useThreeScene({
      ambient: 0.7,
      gridSize: 1000,
      near: 1,
      far: 100000,
      resetKey,
    });

  useEffect(() => {
    const scene = getView()?.scene;
    const camera = getView()?.camera;
    const grid = getView()?.grid;
    const controls = getView()?.controls;
    if (!scene || !camera || !grid || !controls) return;
    geometryRef.current?.dispose();
    const geometry = buildPlanGeometry(regions, map, scale, { baseplate });
    geometryRef.current = geometry;
    console.log('[3D] geometry added', performance.now().toFixed(0));
    for (const { mesh } of geometry.regionMeshes) scene.add(mesh);
    if (geometry.baseplateMesh) scene.add(geometry.baseplateMesh);
    const labels: Sprite[] = [];
    for (const { region, mesh } of geometry.regionMeshes) {
      const name = regionNames?.get(region.id) ?? region.name;
      if (!name) continue;
      const rbox = new Box3().setFromObject(mesh);
      const size = rbox.getSize(new Vector3());
      const center = rbox.getCenter(new Vector3());
      const width = Math.min(400, Math.max(30, Math.max(size.x, size.z) * 0.9));
      const label = makeLabelSprite(
        name,
        new Vector3(center.x, rbox.max.y + 10, center.z),
        width
      );
      scene.add(label);
      labels.push(label);
    }
    const box = new Box3();
    for (const { mesh } of geometry.regionMeshes) box.expandByObject(mesh);
    if (geometry.baseplateMesh) box.expandByObject(geometry.baseplateMesh);
    if (!box.isEmpty()) {
      const center = box.getCenter(new Vector3());
      const size = box.getSize(new Vector3());
      const radius = Math.max(size.x, size.y, size.z) / 2 || 1;
      if (cameraInitialized.current !== camera) {
        camera.position.set(
          center.x + radius * 1.4,
          center.y + radius * 1.2,
          center.z + radius * 1.4
        );
        controls.target.copy(center);
        cameraInitialized.current = camera;
      }
      camera.near = radius / 200;
      camera.far = radius * 100;
      camera.updateProjectionMatrix();
      controls.minDistance = radius / 200;
      controls.maxDistance = radius * 8;
      grid.scale.setScalar(Math.max(radius * 4, 1));
    }
    invalidate();
    return () => {
      for (const { mesh } of geometry.regionMeshes) scene.remove(mesh);
      if (geometry.baseplateMesh) scene.remove(geometry.baseplateMesh);
      for (const label of labels) {
        scene.remove(label);
        label.material.map?.dispose();
        label.material.dispose();
      }
      geometry.dispose();
      if (geometryRef.current === geometry) geometryRef.current = null;
    };
  }, [
    regions,
    map,
    scale,
    baseplate,
    regionNames,
    resetKey,
    getView,
    invalidate,
  ]);

  useEffect(() => {
    const geometry = geometryRef.current;
    if (!geometry) return;
    for (const { region, mesh } of geometry.regionMeshes) {
      const material = mesh.material as MeshLambertMaterial;
      if (highlighted.includes(region.id)) material.emissive.set('#3f3f3f');
      else if (selected === region.id) material.emissive.set('#1f1f1f');
      else material.emissive.set('#000000');
    }
    invalidate();
  }, [highlighted, selected, invalidate]);

  useEffect(() => {
    const scene = getView()?.scene;
    if (!scene) return;
    const cell = scale && scale > 0 ? scale : DEFAULT_CELL_SIZE_MM;
    const { minX, minY } = getPlanOrigin(regions, map);
    const modelKey = (piece: BuildPiece) =>
      `${piece.assetId}:${piece.fillsX}:${piece.fillsY}`;
    const assets = new Map(
      pieces.flatMap((piece) => {
        const asset = modelAssets[piece.assetId];
        return asset
          ? [
              [
                modelKey(piece),
                {
                  ...asset,
                  fillsX: piece.fillsX ?? asset.fillsX,
                  fillsY: piece.fillsY ?? asset.fillsY,
                },
              ] as const,
            ]
          : [];
      })
    );
    const controller = new AbortController();
    const meshes: Mesh[] = [];
    const geometries: ModelGeometry[] = [];
    (async () => {
      const geometryMap = new Map<string, ModelGeometry>();
      for (const [key, asset] of assets) {
        if (controller.signal.aborted) return;
        try {
          const geometry = await loadModelGeometry(asset);
          if (controller.signal.aborted) {
            geometry?.dispose();
            return;
          }
          if (geometry) {
            geometryMap.set(key, geometry);
            geometries.push(geometry);
          }
        } catch (err) {
          console.error(`Failed to load model ${asset.id}:`, err);
        }
      }
      if (controller.signal.aborted) return;
      let totalTriangles = 0;
      for (const piece of pieces) {
        const geometry = geometryMap.get(modelKey(piece));
        if (!geometry) {
          // Fallback: show a placeholder box so the piece is visible.
          const size = Math.min(piece.width, piece.length) * cell;
          const box = new BoxGeometry(
            piece.width * cell,
            size,
            piece.length * cell
          );
          box.translate(
            (piece.x + piece.width / 2 - minX) * cell,
            size / 2,
            (piece.y + piece.length / 2 - minY) * cell
          );
          const mesh = new Mesh(
            box,
            new MeshLambertMaterial({ color: 0xa78bfa })
          );
          scene.add(mesh);
          meshes.push(mesh);
          continue;
        }
        if (totalTriangles + geometry.triangles > MAX_TOTAL_TRIANGLES) continue;
        totalTriangles += geometry.triangles;
        const material =
          geometry.materials[0] ?? new MeshLambertMaterial({ color: 0x888888 });
        const mesh = new Mesh(geometry.geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(pieceMatrix(piece, cell, { x: minX, y: minY }));
        scene.add(mesh);
        meshes.push(mesh);
      }
      invalidate();
    })();
    return () => {
      controller.abort();
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as Material).dispose();
      }
      for (const geometry of geometries) geometry.dispose();
    };
  }, [pieces, modelAssets, regions, map, scale, resetKey, getView, invalidate]);

  useEffect(() => {
    if (!focusPieceId) return;
    const camera = getView()?.camera;
    const controls = getView()?.controls;
    if (!camera || !controls) return;
    const piece = pieces.find((p) => p.id === focusPieceId);
    if (!piece) return;
    const cell = scale && scale > 0 ? scale : DEFAULT_CELL_SIZE_MM;
    const { minX, minY } = getPlanOrigin(regions, map);
    const matrix = pieceMatrix(piece, cell, { x: minX, y: minY });
    const center = new Vector3();
    center.setFromMatrixPosition(matrix);
    controls.target.copy(center);
    const offset = camera.position.clone().sub(controls.target);
    const dist = offset.length();
    const newDist = Math.min(dist, cell * 3);
    offset.normalize().multiplyScalar(newDist);
    camera.position.copy(center).add(offset);
    invalidate();
  }, [focusPieceId, pieces, regions, map, scale, getView, invalidate]);

  return (
    <div
      ref={containerRef}
      className='relative min-h-0 min-w-0 flex-1 cursor-grab active:cursor-grabbing'>
      {contextLost && (
        <div className='absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60'>
          <p className='text-sm text-white'>WebGL context lost.</p>
          <button
            type='button'
            onClick={() => {
              setContextLost(false);
              setResetKey((k) => k + 1);
            }}
            className='rounded-md bg-white px-4 py-2 text-sm font-medium text-black hover:bg-white/90'>
            Retry 3D view
          </button>
        </div>
      )}
      <p className='pointer-events-none absolute bottom-2 left-2 text-xs text-muted-foreground'>
        Drag to rotate · Scroll to zoom · Right-drag to pan
      </p>
    </div>
  );
}
