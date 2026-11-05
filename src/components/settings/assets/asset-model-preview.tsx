import { useLingui } from '@lingui/react/macro';
import { useCallback, useState } from 'react';
import { Box3, Mesh, MeshLambertMaterial, Vector3 } from 'three';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader } from '@/components/ui/loader';
import { useThreeScene, type ThreeScene } from '@/hooks/use-three-scene';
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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const onReady = useCallback(
    ({ scene, camera, controls, grid, invalidate }: ThreeScene) => {
      if (!item) return;
      const controller = new AbortController();
      let mesh: Mesh | null = null;
      let geometry: ModelGeometry | null = null;
      camera.position.set(1.5, 1.2, 1.5);
      controls.target.set(0, 0.5, 0);

      if (!item.previewUrl) {
        setError(t`No preview available`);
        setLoading(false);
        return;
      }
      setError(null);
      setLoading(true);
      const modelAsset: ModelAssetInfo = {
        id: item.id,
        url: item.previewUrl,
        mimeType: item.mimeType,
        width: item.width,
        depth: item.depth,
        height: item.height,
        fillsX: item.fillsX,
        fillsY: item.fillsY,
      };
      loadModelGeometry(modelAsset)
        .then((result) => {
          if (controller.signal.aborted) {
            result?.dispose();
            return;
          }
          if (!result) {
            setError(t`Could not load this model`);
            setLoading(false);
            return;
          }
          geometry = result;
          const material =
            result.materials[0] ?? new MeshLambertMaterial({ color: 0x888888 });
          mesh = new Mesh(result.geometry, material);
          scene.add(mesh);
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
          invalidate();
        })
        .catch((err) => {
          console.error('Failed to load model:', err);
          if (!controller.signal.aborted) {
            setError(t`Could not load this model`);
            setLoading(false);
          }
        });
      return () => {
        controller.abort();
        if (mesh) {
          scene.remove(mesh);
          if (Array.isArray(mesh.material))
            mesh.material.forEach((material) => material.dispose());
          else mesh.material.dispose();
        }
        geometry?.dispose();
      };
    },
    [item, t]
  );
  const { containerRef } = useThreeScene({
    enabled: !!item,
    waitForSize: true,
    ambient: 0.8,
    gridSize: 10,
    near: 0.01,
    far: 1000,
    onReady,
  });

  if (!item) return null;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}>
      <DialogContent className='h-full max-h-[60vh] w-full sm:max-w-3xl'>
        <DialogHeader>
          <DialogTitle>{item.name ?? item.id.slice(0, 8)}</DialogTitle>
          <DialogDescription>
            {t`Drag to rotate · Scroll to zoom · Right-drag to pan`}
          </DialogDescription>
        </DialogHeader>
        <div className='relative h-110 w-full overflow-hidden rounded-md border bg-muted/20'>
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
