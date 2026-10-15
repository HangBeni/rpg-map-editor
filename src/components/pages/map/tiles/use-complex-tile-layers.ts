import { useLingui } from '@lingui/react/macro';
import type {
  ChangeEvent,
  Dispatch,
  PointerEvent,
  RefObject,
  SetStateAction,
} from 'react';
import { useRef } from 'react';
import { toast } from 'sonner';

import type { ComplexTileLayer } from '@/db/schemas/tile-definition/validation';

export type Layer = ComplexTileLayer & { id: string; file: File; url: string };

export const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export function useComplexTileLayers({
  busy,
  gridRef,
  layers,
  selectedId,
  setLayers,
  setSelectedId,
  urls,
}: {
  busy: boolean;
  gridRef: RefObject<HTMLDivElement | null>;
  layers: Layer[];
  selectedId: string | null;
  setLayers: Dispatch<SetStateAction<Layer[]>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  urls: RefObject<Set<string>>;
}) {
  const { t } = useLingui();
  const gesture = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    cellSize: number;
    layer: Layer;
    resize: boolean;
  } | null>(null);
  const selected = layers.find((layer) => layer.id === selectedId);
  const updateLayer = (id: string, patch: Partial<ComplexTileLayer>) => {
    setLayers((current) =>
      current.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer))
    );
  };
  const addFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (!files.length) return;
    if (
      layers.length + files.length > 30 ||
      files.some(
        (file) =>
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > 8 * 1024 * 1024
      ) ||
      [...layers.map((layer) => layer.file), ...files].reduce(
        (sum, file) => sum + file.size,
        0
      ) >
        32 * 1024 * 1024
    ) {
      toast.error(
        t`Use up to 30 JPEG, PNG, or WebP images, at most 8 MB each and 32 MB in total`
      );
      return;
    }
    const added = files.map((file, index): Layer => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      const position = layers.length + index;
      return {
        id: crypto.randomUUID(),
        file,
        url,
        x: position % 10,
        y: Math.floor(position / 10),
        width: 1,
        height: 1,
        rotation: 0,
      };
    });
    setLayers((current) => [...current, ...added]);
    setSelectedId(added.at(-1)!.id);
  };
  const startGesture = (
    event: PointerEvent<HTMLDivElement | HTMLButtonElement>,
    layer: Layer,
    resize = false
  ) => {
    if (busy || event.button !== 0 || gesture.current || !gridRef.current)
      return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedId(layer.id);
    gesture.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      cellSize: gridRef.current.getBoundingClientRect().width / 10,
      layer,
      resize,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveGesture = (event: PointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = Math.round((event.clientX - active.clientX) / active.cellSize);
    const dy = Math.round((event.clientY - active.clientY) / active.cellSize);
    const layer = active.layer;
    updateLayer(
      layer.id,
      active.resize
        ? {
            width: clamp(layer.width + dx, 1, 10 - layer.x),
            height: clamp(layer.height + dy, 1, 10 - layer.y),
          }
        : {
            x: clamp(layer.x + dx, 0, 10 - layer.width),
            y: clamp(layer.y + dy, 0, 10 - layer.height),
          }
    );
  };
  const endGesture = (
    event: PointerEvent<HTMLDivElement>,
    canceled = false
  ) => {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (canceled) updateLayer(active.layer.id, active.layer);
    gesture.current = null;
  };
  const reorder = (offset: number) => {
    setLayers((current) => {
      const index = current.findIndex((layer) => layer.id === selectedId);
      const next = [...current];
      if (index < 0 || index + offset < 0 || index + offset >= current.length)
        return current;
      [next[index], next[index + offset]] = [
        next[index + offset]!,
        next[index]!,
      ];
      return next;
    });
  };
  const duplicateSelected = () => {
    if (!selected) return;
    if (
      layers.length >= 30 ||
      layers.reduce((sum, layer) => sum + layer.file.size, selected.file.size) >
        32 * 1024 * 1024
    ) {
      toast.error(
        t`Use up to 30 JPEG, PNG, or WebP images, at most 8 MB each and 32 MB in total`
      );
      return;
    }
    const copy: Layer = {
      ...selected,
      id: crypto.randomUUID(),
      x:
        selected.x + selected.width < 10
          ? selected.x + 1
          : Math.max(0, selected.x - 1),
      y:
        selected.y + selected.height < 10
          ? selected.y + 1
          : Math.max(0, selected.y - 1),
    };
    setLayers((current) => {
      const index = current.findIndex((layer) => layer.id === selected.id);
      const next = [...current];
      next.splice(index + 1, 0, copy);
      return next;
    });
    setSelectedId(copy.id);
  };
  const rotateSelected = (direction: -1 | 1) => {
    if (!selected) return;
    const width = selected.height;
    const height = selected.width;
    updateLayer(selected.id, {
      rotation: ((selected.rotation + direction * 90 + 360) %
        360) as Layer['rotation'],
      width,
      height,
      x: Math.min(selected.x, 10 - width),
      y: Math.min(selected.y, 10 - height),
    });
  };

  return {
    addFiles,
    duplicateSelected,
    endGesture,
    moveGesture,
    reorder,
    rotateSelected,
    selected,
    startGesture,
    updateLayer,
  };
}
