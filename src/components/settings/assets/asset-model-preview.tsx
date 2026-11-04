import { useLingui } from '@lingui/react/macro';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  GridHelper,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader } from '@/components/ui/loader';
import type { InventoryItem } from '@/trpc/routers/asset';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';
import {
  loadModelGeometry,
  type ModelGeometry,
} from '@/utils/build-plan-models';

export function AssetModelPreview({
  item,
  onClose,
}: {
  item: InventoryItem | null;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const cameraRef = useRef<PerspectiveCamera | null>(null);
  const rendererRef = useRef<WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<GridHelper | null>(null);
  const meshRef = useRef<Mesh | null>(null);
  const geometryRef = useRef<ModelGeometry | null>(null);
  const needsRender = useRef(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Renderer setup (synchronous, before paint).
  useLayoutEffect(() => {
    if (!item) return;
    const container = containerRef.current;
    if (!container) return;

    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    scene.add(new AmbientLight(0xffffff, 0.8));
    const sun = new DirectionalLight(0xffffff, 0.9);
    sun.position.set(1, 2, 0.5);
    scene.add(sun);
    const grid = new GridHelper(10, 10, 0x888888, 0xb0b0b0);
    scene.add(grid);

    const camera = new PerspectiveCamera(
      50,
      (container.clientWidth || 1) / (container.clientHeight || 1),
      0.01,
      1000
    );
    camera.position.set(1.5, 1.2, 1.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.5, 0);

    rendererRef.current = renderer;
    sceneRef.current = scene;
    cameraRef.current = camera;
    controlsRef.current = controls;
    gridRef.current = grid;

    controls.addEventListener('change', () => {
      needsRender.current = true;
    });

    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      if (needsRender.current) {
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
      if (!import.meta.env.DEV) renderer.forceContextLoss();
      container.removeChild(renderer.domElement);
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      gridRef.current = null;
      if (meshRef.current) {
        scene.remove(meshRef.current);
        (meshRef.current.material as Material).dispose();
        meshRef.current = null;
      }
      geometryRef.current?.dispose();
      geometryRef.current = null;
    };
  }, [item]);

  // Model loading (async, after renderer is ready).
  useEffect(() => {
    if (!item) return;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const grid = gridRef.current;
    if (!scene || !camera || !controls || !grid) return;

    const controller = new AbortController();

    const modelAsset: ModelAssetInfo = {
      id: item.id,
      url: item.previewUrl ?? '',
      mimeType: item.mimeType,
      width: item.width,
      depth: item.depth,
      height: item.height,
      fillsX: item.fillsX,
      fillsY: item.fillsY,
    };

    (async () => {
      setError(null);
      if (!item.previewUrl) {
        setError(t`No preview available`);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const geometry = await loadModelGeometry(modelAsset);
        if (controller.signal.aborted) {
          geometry?.dispose();
          return;
        }
        if (!geometry) {
          setError(t`Could not load this model`);
          setLoading(false);
          return;
        }
        const material =
          geometry.materials[0] ?? new MeshLambertMaterial({ color: 0x888888 });
        const mesh = new Mesh(geometry.geometry, material);
        scene.add(mesh);
        meshRef.current = mesh;
        geometryRef.current = geometry;

        const box = new Box3().setFromObject(mesh);
        if (!box.isEmpty()) {
          const center = box.getCenter(new Vector3());
          const size = box.getSize(new Vector3());
          const radius = Math.max(size.x, size.y, size.z) / 2 || 1;
          camera.near = radius / 100;
          camera.far = radius * 100;
          camera.updateProjectionMatrix();
          controls.target.copy(center);
          camera.position.set(
            center.x + radius * 1.5,
            center.y + radius * 1.2,
            center.z + radius * 1.5
          );
          controls.minDistance = radius / 100;
          controls.maxDistance = radius * 10;
          grid.scale.setScalar(Math.max(radius * 4, 1));
        }
        setLoading(false);
        needsRender.current = true;
      } catch (err) {
        console.error('Failed to load model:', err);
        if (!controller.signal.aborted) {
          setError(t`Could not load this model`);
          setLoading(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
  }, [item, t]);

  if (!item) return null;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className='sm:max-w-128'>
        <DialogHeader>
          <DialogTitle>{item.name ?? item.id.slice(0, 8)}</DialogTitle>
          <DialogDescription>
            {t`Drag to rotate · Scroll to zoom · Right-drag to pan`}
          </DialogDescription>
        </DialogHeader>
        <div className='relative h-96 w-full overflow-hidden rounded-md border bg-muted/20'>
          <div
            ref={containerRef}
            className='absolute inset-0 cursor-grab active:cursor-grabbing'
          />
          {loading && (
            <div className='absolute inset-0 flex items-center justify-center'>
              <Loader />
            </div>
          )}
          {error && (
            <div className='absolute inset-0 flex items-center justify-center'>
              <p className='text-sm text-muted-foreground'>{error}</p>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
