import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  RotateCcw,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type SetStateAction } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { FileField } from '@/components/fields/file-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  complexTileFormSchema,
  type TileDefinition,
} from '@/db/schemas/tile-definition/validation';
import { useUnsavedChangesBlocker } from '@/hooks/use-unsaved-changes-blocker';
import { createComplexTile } from '@/server/create-complex-tile';
import { getComplexTile } from '@/server/get-complex-tile';
import { cn } from '@/utils';
import { getComplexTileBounds } from '@/utils/complex-tile';
import { useAppForm } from '@/utils/form';
import { compressImage, imageFileExtensions } from '@/utils/image-upload';

import {
  clamp,
  useComplexTileLayers,
  type Layer,
} from './use-complex-tile-layers';

export function ComplexTileManager({
  tile,
  onClose,
  onSaved,
}: {
  tile?: TileDefinition;
  onClose: () => void;
  onSaved: (tile: TileDefinition) => void | Promise<void>;
}) {
  const { t } = useLingui();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!tile);
  const [loadError, setLoadError] = useState(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const urls = useRef(new Set<string>());
  const form = useAppForm({
    defaultValues: { name: '', category: 'structures', layers: [] as Layer[] },
    validators: { onSubmit: complexTileFormSchema },
    onSubmit: async ({ value: { name, category, layers } }) => {
      if (loading || loadError) return;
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
        for (const layer of layers)
          data.append('files', await compressImage(layer.file));
        const saved = await createComplexTile({ data });
        await onSaved(saved);
        onClose();
      } catch (error) {
        toast.error(t`Failed to save the complex tile`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const { name, category, layers } = useSelector(
    form.store,
    (state) => state.values
  );
  const saving = useSelector(form.store, (state) => state.isSubmitting);
  const {
    blockerOpen,
    requestClose,
    cancel: cancelBlocker,
    confirm: confirmBlocker,
  } = useUnsavedChangesBlocker(() => form.state.isDirty, onClose);
  const setLayers = (value: SetStateAction<Layer[]>) =>
    form.setFieldValue('layers', value);

  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    []
  );
  useEffect(() => {
    if (!tile) return;
    const controller = new AbortController();
    void getComplexTile({ data: { id: tile.id } })
      .then((saved) => {
        if (controller.signal.aborted) return;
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
        form.reset({
          name: saved.name,
          category: saved.category,
          layers: loaded,
        });
        setSelectedId(loaded[0]?.id ?? null);
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setLoadError(true);
        toast.error(t`Failed to load the complex tile`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [tile, t, form]);
  const busy = saving || loading || loadError;
  const bounds = getComplexTileBounds(layers);
  const width = bounds.width;
  const height = bounds.height;
  const {
    addFiles,
    duplicateSelected,
    endGesture,
    moveGesture,
    reorder,
    rotateSelected,
    selected,
    startGesture,
    updateLayer,
  } = useComplexTileLayers({
    busy: saving || loading || loadError,
    gridRef,
    layers,
    selectedId,
    setLayers,
    setSelectedId,
    urls,
  });

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !saving) requestClose();
        }}>
        <DialogContent
          className='max-h-[90dvh] overflow-y-auto sm:max-w-5xl'
          showCloseButton={!saving}>
          <DialogHeader>
            <DialogTitle>{t`Complex tile manager`}</DialogTitle>
            <DialogDescription>{t`Arrange images on a 10 × 10 grid. Drag to move; use the corner handle or size fields to resize. The outlined area becomes one tile asset.`}</DialogDescription>
          </DialogHeader>
          <form.Form
            form={form}
            className='grid gap-5 md:grid-cols-[minmax(0,1fr)_16rem]'
            submitDisabled={loading || loadError}>
            <div className='min-w-0'>
              <div className='mb-2 flex items-center justify-between text-sm'>
                <span>{t`10 × 10 workspace`}</span>
                <span
                  aria-live='polite'
                  className='text-success'>{t`Footprint: ${width} × ${height} cells`}</span>
              </div>
              <div
                ref={gridRef}
                className='relative aspect-square touch-none overflow-hidden border border-input bg-background'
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
                      'absolute cursor-move touch-none focus-visible:outline-2 focus-visible:outline-ring',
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
                    {selectedId === layer.id && !busy && (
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
                    )}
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
                  <div className='pointer-events-none absolute inset-0 flex items-center justify-center p-8 text-center text-sm text-muted-foreground'>{t`Upload images to start building your tile.`}</div>
                )}
                {loading && (
                  <div className='absolute inset-0 flex items-center justify-center bg-background text-sm text-muted-foreground'>{t`Loading...`}</div>
                )}
              </div>
            </div>
            <fieldset disabled={busy} className='min-w-0 space-y-4'>
              <form.AppField name='name'>
                {({ TextField }) => (
                  <TextField label={t`Tile name`} maxLength={40} />
                )}
              </form.AppField>
              <form.AppField name='category'>
                {({ TextField }) => (
                  <TextField label={t`Category`} maxLength={32} />
                )}
              </form.AppField>
              <FileField
                label={t`Images`}
                allowed={imageFileExtensions}
                disabled={busy}
                multiple
                optional
                value={[]}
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
                        selectedId === layer.id &&
                          'border-sky-400 bg-sky-500/10'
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
              {selected && (
                <div className='space-y-3 border-t pt-3'>
                  <div className='grid gap-1'>
                    <Button
                      type='button'
                      variant='outline'
                      onClick={duplicateSelected}>
                      <Copy />
                      {t`Duplicate`}
                    </Button>
                    <div className='flex w-full gap-2'>
                      <Button
                        type='button'
                        size='icon'
                        variant='outline'
                        className='flex-1'
                        aria-label={t`Rotate left`}
                        onClick={() => rotateSelected(-1)}>
                        <RotateCcw />
                      </Button>
                      <Button
                        type='button'
                        size='icon'
                        variant='outline'
                        className='flex-1'
                        aria-label={t`Rotate right`}
                        onClick={() => rotateSelected(1)}>
                        <RotateCw />
                      </Button>
                    </div>
                    <div className='flex w-full gap-2'>
                      <Button
                        type='button'
                        size='icon'
                        variant='outline'
                        className='flex-1'
                        aria-label={t`Bring forward`}
                        disabled={layers.at(-1)?.id === selectedId}
                        onClick={() => reorder(1)}>
                        <ArrowUp />
                      </Button>
                      <Button
                        type='button'
                        size='icon'
                        variant='outline'
                        className='flex-1'
                        aria-label={t`Send backward`}
                        disabled={layers[0]?.id === selectedId}
                        onClick={() => reorder(-1)}>
                        <ArrowDown />
                      </Button>
                    </div>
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
              )}
              <p className='text-justify text-xs text-muted-foreground'>{t`Saving merges the layers into one image. Select it in the tile library, then click the map to place it. Undo restores the entire footprint.`}</p>
              <div className='grid gap-2'>
                <form.SubmitButton
                  disabled={
                    busy || !layers.length || !name.trim() || !category.trim()
                  }>
                  {saving ? t`Saving…` : t`Save complex tile`}
                </form.SubmitButton>
                <Button
                  type='button'
                  variant='ghost'
                  disabled={saving}
                  onClick={() => requestClose()}>{t`Cancel`}</Button>
              </div>
            </fieldset>
          </form.Form>
        </DialogContent>
      </Dialog>
      <BlockerDialog
        open={blockerOpen}
        onCancel={cancelBlocker}
        onProceed={confirmBlocker}
        title={t`Discard unsaved changes?`}
        confirmLabel={t`Discard changes`}
        destructive
      />
    </>
  );
}
