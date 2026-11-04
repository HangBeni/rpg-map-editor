import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  Box3,
  BoxGeometry,
  CanvasTexture,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  Vector3,
  DirectionalLight,
  GridHelper,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
  type Material,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import type {
  BuildPiece,
  BuildRegion,
} from '@/db/schemas/map-build-plan/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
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
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const cameraRef = useRef<PerspectiveCamera | null>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<GridHelper | null>(null);
  const geometryRef = useRef<PlanGeometry | null>(null);
  const needsRender = useRef(true);
  const cameraInitialized = useRef(false);
  const [contextLost, setContextLost] = useState(false);
  const [resetKey, setResetKey] = useState(0);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    container.appendChild(renderer.domElement);
    console.log('[3D] renderer created', performance.now().toFixed(0));
    const scene = new Scene();
    scene.add(new AmbientLight(0xffffff, 0.7));
    const sun = new DirectionalLight(0xffffff, 0.9);
    sun.position.set(1, 2, 0.5);
    scene.add(sun);
    const grid = new GridHelper(1000, 10, 0x888888, 0xb0b0b0);
    scene.add(grid);
    const camera = new PerspectiveCamera(
      50,
      (container.clientWidth || 1) / (container.clientHeight || 1),
      1,
      100000
    );
    // A fresh camera starts unpositioned. Reset the flag so the geometry effect
    // positions it. Without this, StrictMode's remount reuses the flag set by the
    // discarded first camera, leaving the live camera at the origin (blank view).
    cameraInitialized.current = false;
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    controlsRef.current = controls;
    gridRef.current = grid;
    let interacting = false;
    controls.addEventListener('start', () => {
      interacting = true;
    });
    controls.addEventListener('end', () => {
      interacting = false;
    });
    controls.addEventListener('change', () => {
      needsRender.current = true;
    });
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (interacting || needsRender.current) {
        controls.update();
        renderer.render(scene, camera);
        needsRender.current = false;
      }
    };
    loop();
    const observer = new ResizeObserver(() => {
      const width = container.clientWidth || 1;
      const height = container.clientHeight || 1;
      renderer.setSize(width, height);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      needsRender.current = true;
    });
    observer.observe(container);
    const onContextLost = (event: Event) => {
      event.preventDefault();
      console.log('[3D] context LOST', performance.now().toFixed(0));
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      needsRender.current = true;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored
    );
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener(
        'webglcontextlost',
        onContextLost
      );
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored
      );
      controls.dispose();
      renderer.dispose();
      // In dev, StrictMode double-invokes this effect (mount → cleanup → remount).
      // Calling forceContextLoss() there makes the GPU lose the freshly re-created
      // context, leaving the view blank. Skip it in dev; the tab-switch leak is
      // recoverable with a hard refresh. In production StrictMode is off, so we
      // force the loss to release the context immediately on tab switch.
      if (!import.meta.env.DEV) renderer.forceContextLoss();
      container.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      gridRef.current = null;
    };
  }, [resetKey]);

  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const grid = gridRef.current;
    const controls = controlsRef.current;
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
      if (!cameraInitialized.current) {
        camera.position.set(
          center.x + radius * 1.4,
          center.y + radius * 1.2,
          center.z + radius * 1.4
        );
        controls.target.copy(center);
        cameraInitialized.current = true;
      }
      camera.near = radius / 200;
      camera.far = radius * 100;
      camera.updateProjectionMatrix();
      controls.minDistance = radius / 200;
      controls.maxDistance = radius * 8;
      grid.scale.setScalar(Math.max(radius * 4, 1));
    }
    needsRender.current = true;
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
  }, [regions, map, scale, baseplate, regionNames, resetKey]);

  useEffect(() => {
    const geometry = geometryRef.current;
    if (!geometry) return;
    for (const { region, mesh } of geometry.regionMeshes) {
      const material = mesh.material as MeshLambertMaterial;
      if (highlighted.includes(region.id)) material.emissive.set('#3f3f3f');
      else if (selected === region.id) material.emissive.set('#1f1f1f');
      else material.emissive.set('#000000');
    }
    needsRender.current = true;
  }, [highlighted, selected]);

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const cell = scale && scale > 0 ? scale : DEFAULT_CELL_SIZE_MM;
    const { minX, minY } = getPlanOrigin(regions, map);
    const assetIds = new Set(pieces.map((p) => p.assetId));
    const assets = [...assetIds]
      .map((id) => modelAssets[id])
      .filter((a): a is ModelAssetInfo => !!a);
    const controller = new AbortController();
    const meshes: Mesh[] = [];
    const geometries: ModelGeometry[] = [];
    (async () => {
      const geometryMap = new Map<string, ModelGeometry>();
      for (const asset of assets) {
        if (controller.signal.aborted) return;
        try {
          const geometry = await loadModelGeometry(asset);
          if (controller.signal.aborted) {
            geometry?.dispose();
            return;
          }
          if (geometry) {
            geometryMap.set(asset.id, geometry);
            geometries.push(geometry);
          }
        } catch (err) {
          console.error(`Failed to load model ${asset.id}:`, err);
        }
      }
      if (controller.signal.aborted) return;
      let totalTriangles = 0;
      for (const piece of pieces) {
        const geometry = geometryMap.get(piece.assetId);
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
      needsRender.current = true;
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
  }, [pieces, modelAssets, regions, map, scale, resetKey]);

  useEffect(() => {
    if (!focusPieceId) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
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
    needsRender.current = true;
  }, [focusPieceId, pieces, regions, map, scale]);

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
