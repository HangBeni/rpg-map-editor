import { useLingui } from '@lingui/react/macro';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent,
} from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type {
  ComplexTileLayer,
  TileDefinition,
} from '@/db/schemas/tile-definition/validation';
import { createComplexTile } from '@/server/create-complex-tile';
import { getComplexTile } from '@/server/get-complex-tile';
import { cn } from '@/utils';
import { getComplexTileBounds } from '@/utils/complex-tile';

type Layer = ComplexTileLayer & { id: string; file: File; url: string };
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export function ComplexTileManager({
  tile,
  onClose,
  onSaved,
}: {
  tile?: TileDefinition;
  onClose: () => void;
  onSaved: (tile: TileDefinition) => void;
}) {
  const { t } = useLingui();
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('structures');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(!!tile);
  const [loadError, setLoadError] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const gesture = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    cellSize: number;
    layer: Layer;
    resize: boolean;
  } | null>(null);
  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    []
  );
  useEffect(() => {
    if (!tile) return;
    let canceled = false;
    void getComplexTile({ data: { id: tile.id } })
      .then((saved) => {
        if (canceled) return;
        const loaded = saved.layers.map((layer): Layer => {
          const bytes = Uint8Array.from(atob(layer.base64), (character) =>
            character.charCodeAt(0)
          );
          const file = new File([bytes], layer.name, { type: layer.mimeType });
          const url = URL.createObjectURL(file);
          urls.current.add(url);
          return {
            id: crypto.randomUUID(),
            file,
            url,
            x: layer.x,
            y: layer.y,
            width: layer.width,
            height: layer.height,
            rotation: layer.rotation,
          };
        });
        setLayers(loaded);
        setSelectedId(loaded[0]?.id ?? null);
        setName(saved.name);
        setCategory(saved.category);
      })
      .catch((error) => {
        if (canceled) return;
        setLoadError(true);
        toast.error(t`Failed to load the complex tile`, {
          description: error instanceof Error ? error.message : undefined,
        });
      })
      .finally(() => {
        if (!canceled) setLoading(false);
      });
    return () => {
      canceled = true;
    };
  }, [tile, t]);
  const busy = saving || loading || loadError;
  const selected = layers.find((layer) => layer.id === selectedId);
  const bounds = getComplexTileBounds(layers);
  const width = bounds.width;
  const height = bounds.height;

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
  const save = async () => {
    if (busy || !layers.length || !name.trim() || !category.trim()) return;
    setSaving(true);
    try {
      const data = new FormData();
      data.set(
        'layout',
        JSON.stringify({
          id: tile?.id,
          name,
          category,
          layers: layers.map(({ x, y, width, height, rotation }) => ({
            x,
            y,
            width,
            height,
            rotation,
          })),
        })
      );
      for (const layer of layers) data.append('files', layer.file);
      const saved = await createComplexTile({ data });
      onSaved(saved);
      onClose();
    } catch (error) {
      toast.error(t`Failed to save the complex tile`, {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}>
      <DialogContent
        className='max-h-[90dvh] overflow-y-auto sm:max-w-5xl'
        showCloseButton={!saving}>
        <DialogHeader>
          <DialogTitle>{t`Complex tile manager`}</DialogTitle>
          <DialogDescription>{t`Arrange images on a 10 × 10 grid. Drag to move; use the corner handle or size fields to resize. The outlined area becomes one tile asset.`}</DialogDescription>
        </DialogHeader>
        <div className='grid gap-5 md:grid-cols-[minmax(0,1fr)_16rem]'>
          <div className='min-w-0'>
            <div className='mb-2 flex items-center justify-between text-sm'>
              <span>{t`10 × 10 workspace`}</span>
              <span
                aria-live='polite'
                className='text-emerald-500'>{t`Footprint: ${width} × ${height} cells`}</span>
            </div>
            <div
              ref={gridRef}
              className='relative aspect-square touch-none overflow-hidden border border-zinc-600 bg-zinc-950'
              onPointerMove={moveGesture}
              onPointerUp={(event) => endGesture(event)}
              onPointerCancel={(event) => endGesture(event, true)}
              onLostPointerCapture={(event) => endGesture(event)}>
              {layers.map((layer) => (
                <div
                  key={layer.id}
                  role='button'
                  tabIndex={busy ? -1 : 0}
                  aria-label={layer.file.name}
                  aria-pressed={selectedId === layer.id}
                  className={cn(
                    'absolute cursor-move touch-none focus-visible:outline-2 focus-visible:outline-sky-400',
                    selectedId === layer.id &&
                      'outline-2 -outline-offset-2 outline-sky-400'
                  )}
                  style={{
                    left: `${layer.x * 10}%`,
                    top: `${layer.y * 10}%`,
                    width: `${layer.width * 10}%`,
                    height: `${layer.height * 10}%`,
                  }}
                  onFocus={() => setSelectedId(layer.id)}
                  onPointerDown={(event) => startGesture(event, layer)}
                  onKeyDown={(event) => {
                    if (busy || event.target !== event.currentTarget) return;
                    const delta = {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    }[event.key];
                    if (delta) {
                      event.preventDefault();
                      updateLayer(layer.id, {
                        x: clamp(layer.x + delta[0]!, 0, 10 - layer.width),
                        y: clamp(layer.y + delta[1]!, 0, 10 - layer.height),
                      });
                    } else if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelectedId(layer.id);
                    }
                  }}>
                  <img
                    src={layer.url}
                    alt=''
                    draggable={false}
                    className='pointer-events-none absolute top-1/2 left-1/2 max-w-none object-fill select-none'
                    style={{
                      width:
                        layer.rotation % 180 === 0
                          ? '100%'
                          : `${(layer.height / layer.width) * 100}%`,
                      height:
                        layer.rotation % 180 === 0
                          ? '100%'
                          : `${(layer.width / layer.height) * 100}%`,
                      transform: `translate(-50%, -50%) rotate(${layer.rotation}deg)`,
                    }}
                  />
                  {selectedId === layer.id && !busy ? (
                    <button
                      type='button'
                      aria-label={t`Resize image`}
                      className='absolute right-0 bottom-0 z-10 size-5 cursor-se-resize touch-none border-2 border-white bg-sky-500'
                      onPointerDown={(event) =>
                        startGesture(event, layer, true)
                      }
                      onKeyDown={(event) => {
                        const delta = {
                          ArrowLeft: [-1, 0],
                          ArrowRight: [1, 0],
                          ArrowUp: [0, -1],
                          ArrowDown: [0, 1],
                        }[event.key];
                        if (!delta) return;
                        event.preventDefault();
                        event.stopPropagation();
                        updateLayer(layer.id, {
                          width: clamp(
                            layer.width + delta[0]!,
                            1,
                            10 - layer.x
                          ),
                          height: clamp(
                            layer.height + delta[1]!,
                            1,
                            10 - layer.y
                          ),
                        });
                      }}
                    />
                  ) : null}
                </div>
              ))}
              <div
                className='pointer-events-none absolute inset-0'
                style={{
                  backgroundImage:
                    'linear-gradient(to right, #71717a66 1px, transparent 1px), linear-gradient(to bottom, #71717a66 1px, transparent 1px)',
                  backgroundSize: '10% 10%',
                }}
              />
              {layers.length ? (
                <div
                  className='pointer-events-none absolute border-2 border-dashed border-emerald-400'
                  style={{
                    left: `${bounds.x * 10}%`,
                    top: `${bounds.y * 10}%`,
                    width: `${width * 10}%`,
                    height: `${height * 10}%`,
                  }}
                />
              ) : (
                <div className='pointer-events-none absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-zinc-400'>{t`Upload images to start building your tile.`}</div>
              )}
              {loading ? (
                <div className='absolute inset-0 flex items-center justify-center bg-zinc-950 text-sm text-zinc-400'>{t`Loading...`}</div>
              ) : null}
            </div>
            <p className='mt-2 text-xs text-muted-foreground'>{t`Images snap to whole cells and stretch to the selected size. Empty outer cells are trimmed; gaps inside the footprint stay transparent.`}</p>
          </div>
          <fieldset disabled={busy} className='min-w-0 space-y-4'>
            <label className='block space-y-1 text-sm'>
              <span>{t`Tile name`}</span>
              <Input
                value={name}
                maxLength={40}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className='block space-y-1 text-sm'>
              <span>{t`Category`}</span>
              <Input
                value={category}
                maxLength={32}
                onChange={(event) => setCategory(event.target.value)}
              />
            </label>
            <Button
              type='button'
              variant='outline'
              className='w-full'
              onClick={() => fileInput.current?.click()}>
              <Upload />
              {t`Upload images`}
            </Button>
            <input
              ref={fileInput}
              type='file'
              multiple
              accept='image/jpeg,image/png,image/webp'
              className='hidden'
              onChange={addFiles}
            />
            <div className='space-y-2'>
              <p className='text-sm font-medium'>{t`Layers (top first)`}</p>
              <div className='max-h-40 space-y-1 overflow-y-auto'>
                {layers.toReversed().map((layer) => (
                  <button
                    key={layer.id}
                    type='button'
                    aria-pressed={selectedId === layer.id}
                    onClick={() => setSelectedId(layer.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded border p-2 text-left text-xs',
                      selectedId === layer.id && 'border-sky-400 bg-sky-500/10'
                    )}>
                    <img
                      src={layer.url}
                      alt=''
                      className='size-7 shrink-0 object-contain'
                    />
                    <span className='truncate'>{layer.file.name}</span>
                  </button>
                ))}
              </div>
            </div>
            {selected ? (
              <div className='space-y-3 border-t pt-3'>
                <div className='grid grid-cols-2 gap-2'>
                  {(['x', 'y', 'width', 'height'] as const).map((field) => (
                    <label key={field} className='space-y-1 text-xs'>
                      <span>
                        {
                          {
                            x: t`Column`,
                            y: t`Row`,
                            width: t`Width`,
                            height: t`Height`,
                          }[field]
                        }
                      </span>
                      <Input
                        type='number'
                        min={1}
                        max={
                          field === 'x'
                            ? 11 - selected.width
                            : field === 'y'
                              ? 11 - selected.height
                              : field === 'width'
                                ? 10 - selected.x
                                : 10 - selected.y
                        }
                        value={
                          selected[field] +
                          (field === 'x' || field === 'y' ? 1 : 0)
                        }
                        onChange={(event) => {
                          const raw = event.target.valueAsNumber;
                          if (!Number.isFinite(raw)) return;
                          const max = Number(event.target.max);
                          updateLayer(selected.id, {
                            [field]:
                              clamp(Math.round(raw), 1, max) -
                              (field === 'x' || field === 'y' ? 1 : 0),
                          });
                        }}
                      />
                    </label>
                  ))}
                </div>
                <div className='flex flex-wrap gap-1'>
                  <Button
                    type='button'
                    variant='outline'
                    onClick={duplicateSelected}>
                    <Copy />
                    {t`Duplicate`}
                  </Button>
                  <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    aria-label={t`Rotate left`}
                    onClick={() => rotateSelected(-1)}>
                    <RotateCcw />
                  </Button>
                  <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    aria-label={t`Rotate right`}
                    onClick={() => rotateSelected(1)}>
                    <RotateCw />
                  </Button>
                  <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    aria-label={t`Bring forward`}
                    disabled={layers.at(-1)?.id === selectedId}
                    onClick={() => reorder(1)}>
                    <ArrowUp />
                  </Button>
                  <Button
                    type='button'
                    size='icon'
                    variant='outline'
                    aria-label={t`Send backward`}
                    disabled={layers[0]?.id === selectedId}
                    onClick={() => reorder(-1)}>
                    <ArrowDown />
                  </Button>
                  <Button
                    type='button'
                    variant='outline'
                    onClick={() => {
                      if (
                        layers.every(
                          (layer) =>
                            layer.id === selectedId ||
                            layer.url !== selected.url
                        )
                      ) {
                        URL.revokeObjectURL(selected.url);
                        urls.current.delete(selected.url);
                      }
                      setLayers((current) =>
                        current.filter((layer) => layer.id !== selectedId)
                      );
                      setSelectedId(null);
                    }}>
                    <Trash2 />
                    {t`Remove`}
                  </Button>
                </div>
              </div>
            ) : null}
            <p className='text-xs text-muted-foreground'>{t`Saving merges the layers into one image. Select it in the tile library, then click the map to place it. Undo restores the entire footprint.`}</p>
          </fieldset>
        </div>
        <div className='flex justify-end gap-2'>
          <Button
            type='button'
            variant='ghost'
            disabled={saving}
            onClick={onClose}>{t`Cancel`}</Button>
          <Button
            type='button'
            disabled={
              busy || !layers.length || !name.trim() || !category.trim()
            }
            onClick={() => void save()}>
            {saving ? t`Saving…` : t`Save complex tile`}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
