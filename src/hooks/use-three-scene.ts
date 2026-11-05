import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  AmbientLight,
  DirectionalLight,
  GridHelper,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export type ThreeScene = {
  scene: Scene;
  camera: PerspectiveCamera;
  controls: OrbitControls;
  grid: GridHelper;
  invalidate: () => void;
};

export function useThreeScene({
  enabled = true,
  waitForSize = false,
  resetKey = 0,
  ambient,
  gridSize,
  near,
  far,
  onReady,
}: {
  enabled?: boolean;
  waitForSize?: boolean;
  resetKey?: number;
  ambient: number;
  gridSize: number;
  near: number;
  far: number;
  onReady?: (view: ThreeScene) => void | (() => void);
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<ThreeScene | null>(null);
  const needsRender = useRef(true);
  const [contextLost, setContextLost] = useState(false);

  useLayoutEffect(() => {
    if (!enabled) return;
    let initFrame = 0;
    let cleanup: (() => void) | undefined;
    const init = () => {
      const container = containerRef.current;
      if (
        !container ||
        (waitForSize && (!container.clientWidth || !container.clientHeight))
      ) {
        if (waitForSize) initFrame = requestAnimationFrame(init);
        return;
      }
      const width = container.clientWidth || 1;
      const height = container.clientHeight || 1;
      const renderer = new WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      container.appendChild(renderer.domElement);
      const scene = new Scene();
      scene.add(new AmbientLight(0xffffff, ambient));
      const sun = new DirectionalLight(0xffffff, 0.9);
      sun.position.set(1, 2, 0.5);
      scene.add(sun);
      const grid = new GridHelper(gridSize, 10, 0x888888, 0xb0b0b0);
      scene.add(grid);
      const camera = new PerspectiveCamera(50, width / height, near, far);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      const view = {
        scene,
        camera,
        controls,
        grid,
        invalidate: () => {
          needsRender.current = true;
        },
      };
      viewRef.current = view;
      needsRender.current = true;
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
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (waitForSize && (!w || !h)) return;
        renderer.setSize(w || 1, h || 1);
        camera.aspect = (w || 1) / (h || 1);
        camera.updateProjectionMatrix();
        needsRender.current = true;
      });
      observer.observe(container);
      const onLost = (event: Event) => {
        event.preventDefault();
        setContextLost(true);
      };
      const onRestored = () => {
        setContextLost(false);
        needsRender.current = true;
      };
      renderer.domElement.addEventListener('webglcontextlost', onLost);
      renderer.domElement.addEventListener('webglcontextrestored', onRestored);
      const disposeContent = onReady?.(view);
      cleanup = () => {
        disposeContent?.();
        cancelAnimationFrame(frame);
        observer.disconnect();
        renderer.domElement.removeEventListener('webglcontextlost', onLost);
        renderer.domElement.removeEventListener(
          'webglcontextrestored',
          onRestored
        );
        grid.geometry.dispose();
        if (Array.isArray(grid.material))
          grid.material.forEach((material) => material.dispose());
        else grid.material.dispose();
        controls.dispose();
        renderer.dispose();
        // StrictMode can reuse the context during its development remount.
        if (!import.meta.env.DEV) renderer.forceContextLoss();
        renderer.domElement.remove();
        viewRef.current = null;
      };
    };
    init();
    return () => {
      cancelAnimationFrame(initFrame);
      cleanup?.();
    };
  }, [enabled, waitForSize, resetKey, ambient, gridSize, near, far, onReady]);

  const getView = useCallback(() => viewRef.current, []);
  const invalidate = useCallback(() => {
    needsRender.current = true;
  }, []);
  return { containerRef, getView, invalidate, contextLost, setContextLost };
}
