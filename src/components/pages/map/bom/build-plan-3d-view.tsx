import { useEffect, useLayoutEffect, useRef } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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

import type { BuildPiece, BuildRegion } from '@/db/schemas/map-build-plan/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';
import {
  buildPlanGeometry,
  getPlanOrigin,
  DEFAULT_CELL_SIZE_MM,
  type PlanGeometry,
} from '@/utils/build-plan-stl';
import {
  loadModelGeometry,
  pieceMatrix,
  MAX_TOTAL_TRIANGLES,
  type ModelGeometry,
} from '@/utils/build-plan-models';

function makeLabelSprite(text: string, position: Vector3, width: number): Sprite {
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

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    container.appendChild(renderer.domElement);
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
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
      container.removeChild(renderer.domElement);
      sceneRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      controlsRef.current = null;
      gridRef.current = null;
    };
  }, []);

  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const grid = gridRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !grid || !controls) return;
    geometryRef.current?.dispose();
    const geometry = buildPlanGeometry(regions, map, scale, { baseplate });
    geometryRef.current = geometry;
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
      camera.near = radius / 100;
      camera.far = radius * 100;
      camera.updateProjectionMatrix();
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
  }, [regions, map, scale, baseplate, regionNames]);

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
    let cancelled = false;
    const meshes: Mesh[] = [];
    const geometries: ModelGeometry[] = [];
    (async () => {
      const geometryMap = new Map<string, ModelGeometry>();
      for (const asset of assets) {
        if (cancelled) return;
        if (!geometryMap.has(asset.id)) {
          try {
            const geometry = await loadModelGeometry(asset);
            if (geometry) {
              geometryMap.set(asset.id, geometry);
              geometries.push(geometry);
            }
          } catch (err) {
            console.error(`Failed to load model ${asset.id}:`, err);
          }
        }
      }
      if (cancelled) return;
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
      cancelled = true;
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.geometry.dispose();
        (mesh.material as Material).dispose();
      }
      for (const geometry of geometries) geometry.dispose();
    };
  }, [pieces, modelAssets, regions, map, scale]);

  return (
    <div
      ref={containerRef}
      className='relative min-h-0 min-w-0 flex-1 cursor-grab active:cursor-grabbing'
    >
      <p className='pointer-events-none absolute bottom-2 left-2 text-xs text-muted-foreground'>
        Drag to rotate · Scroll to zoom · Right-drag to pan
      </p>
    </div>
  );
}
