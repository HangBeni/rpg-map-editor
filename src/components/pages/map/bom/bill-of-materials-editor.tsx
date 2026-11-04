import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import {
  AlertTriangle,
  Box,
  ChevronDown,
  Clipboard,
  Download,
  Layers,
  ListChecks,
  Package,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { ulid } from 'ulidx';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  saveBuildPlanSchema,
  type BuildPiece,
  type BuildRegion,
} from '@/db/schemas/map-build-plan/validation';
import type { MapWithChunks } from '@/db/schemas/map/validation';
import { exportBuildPlan } from '@/server/export-build-plan';
import { uploadAsset } from '@/server/upload-asset';
import { getBuildRectangleCells } from '@/utils/bill-of-materials';
import type { BomLine, Plan } from '@/utils/bill-of-materials';
import { buildPlanStlBlob } from '@/utils/build-plan-stl';
import type { ModelAssetInfo } from '@/trpc/routers/bill-of-materials';
import { cn } from '@/utils/index';
import { useAppForm } from '@/utils/form';

import { BuildPlanParts } from './bill-of-materials-parts';
import { BuildPlanRegions } from './bill-of-materials-regions';
import { BuildPlan3DView } from './build-plan-3d-view';
import { BuildRegionPreview, type BuildMode } from './build-region-preview';
import { useBuildPlanPresentation } from './use-build-plan-presentation';

export function BuildPlanEditor({
  mapId,
  name,
  initial,
  latestVersion,
  map,
  modelAssets = {},
  onDirtyChange,
  onClose,
}: {
  mapId: string;
  name: string;
  initial: Plan;
  latestVersion: number;
  map: MapWithChunks;
  modelAssets?: Record<string, ModelAssetInfo>;
  onDirtyChange: (dirty: boolean) => void;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { trpc, trpcClient, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [plan, setPlan] = useState<Plan>(initial),
    [suggestions, setSuggestions] = useState<BuildRegion[]>([]),
    [selected, setSelected] = useState<string | null>(null),
    [hovered, setHovered] = useState<string[]>([]),
    [view, setView] = useState('parts'),
    [sparePercent, setSparePercent] = useState(0),
    [baseplate, setBaseplate] = useState(true),
    [mode, setMode] = useState<BuildMode>('select'),
    [selectedPieceId, setSelectedPieceId] = useState<string | null>(null),
    [dirty, setDirty] = useState(false),
    [error, setError] = useState(''),
    [status, setStatus] = useState(''),
    [suggesting, setSuggesting] = useState(false),
    [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const savedPlan = useRef(initial);
  const currentPlan = useRef(initial);
  const dirtyRef = useRef(false);
  const setDirtyState = (next: boolean) => {
    dirtyRef.current = next;
    setDirty(next);
    onDirtyChange(next);
  };
  const save = useMutation(trpc.billOfMaterials.save.mutationOptions());
  const change = (next: Plan) => {
    const changed =
      next.scale !== savedPlan.current.scale ||
      JSON.stringify(next.regions) !==
        JSON.stringify(savedPlan.current.regions) ||
      JSON.stringify(next.pieces) !== JSON.stringify(savedPlan.current.pieces);
    setPlan(next);
    currentPlan.current = next;
    // Sticky: once dirty, stays dirty until save, so unsaved suggestion
    // edits are not silently cleared by later plan edits.
    setDirtyState(dirtyRef.current || changed);
    setStatus('');
  };
  const form = useAppForm({
    defaultValues: {},
    onSubmit: async () => {
      if (
        !dirty ||
        save.isPending ||
        suggesting ||
        latestVersion > plan.version
      )
        return;
      setError('');
      const parsed = saveBuildPlanSchema.safeParse({
        mapId,
        expectedVersion: plan.version,
        scale: plan.scale,
        regions: plan.regions,
        pieces: plan.pieces,
      });
      if (!parsed.success) {
        setError(parsed.error.issues.map((issue) => issue.message).join('; '));
        return;
      }
      try {
        const saved = await save.mutateAsync(parsed.data);
        savedPlan.current = saved;
        currentPlan.current = saved;
        setPlan(saved);
        setDirtyState(false);
        setStatus(t`Saved`);
        await queryClient.invalidateQueries(
          trpc.billOfMaterials.get.queryOptions({ mapId })
        );
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t`Could not save`);
      }
    },
  });
  const presentation = useBuildPlanPresentation(
    plan,
    suggestions,
    sparePercent
  );
  const { allRegions, mapLabels, scale, bom, warnings, attentionCount } =
    presentation;
  const region = allRegions.find((candidate) => candidate.id === selected);
  const confirmRegion = allRegions.find(
    (candidate) => candidate.id === confirmRemove
  );
  const updateRegion = (id: string, patch: Partial<BuildRegion>) => {
    if (save.isPending) return;
    const candidate = allRegions.find((item) => item.id === id);
    if (!candidate) return;
    const next = { ...candidate, ...patch };
    if (suggestions.some((item) => item.id === id)) {
      if (patch.disposition && patch.disposition !== 'review') {
        setSuggestions(suggestions.filter((item) => item.id !== id));
        change({ ...plan, regions: [...plan.regions, next] });
      } else {
        setSuggestions(
          suggestions.map((item) => (item.id === id ? next : item))
        );
        // Editing a suggestion (e.g. drawing its cells) is unsaved work too.
        setDirtyState(true);
      }
    } else
      change({
        ...plan,
        regions: plan.regions.map((item) => (item.id === id ? next : item)),
      });
  };
  const update = (patch: Partial<BuildRegion>) => {
    if (selected) updateRegion(selected, patch);
  };
  const add = () => {
    const next: BuildRegion = {
      id: ulid(),
      source: null,
      name: t`Region ${plan.regions.length + 1}`,
      shape: 'box',
      disposition: 'included',
      x: map.minX,
      y: map.minY,
      width: 1,
      length: 1,
      height: null,
      cells: [],
      reason: '',
    };
    change({ ...plan, regions: [...plan.regions, next] });
    setSelected(next.id);
    setMode('draw');
  };
  const removeRegion = (id: string) => {
    if (suggestions.some((item) => item.id === id))
      setSuggestions(suggestions.filter((item) => item.id !== id));
    else
      change({
        ...plan,
        regions: plan.regions.filter((item) => item.id !== id),
      });
    if (selected === id) setSelected(null);
    setConfirmRemove(null);
    setHovered([]);
  };
  const setShape = (shape: BuildRegion['shape']) => {
    if (!region) return;
    const needsCells = shape === 'outline' || shape === 'area';
    if (
      needsCells &&
      !region.cells.length &&
      region.width * region.length > 10000
    ) {
      setError(t`Select at most 10,000 cells.`);
      return;
    }
    update({
      shape,
      cells:
        needsCells && !region.cells.length
          ? getBuildRectangleCells(region)
          : region.cells,
    });
  };
  const suggest = async () => {
    setSuggesting(true);
    setError('');
    try {
      const result = await trpcClient.billOfMaterials.suggest.query({ mapId });
      setSuggestions((previous) => {
        const merged = new Map(previous.map((item) => [item.id, item]));
        for (const item of result.regions) {
          if (
            !currentPlan.current.regions.some((saved) => saved.id === item.id)
          )
            merged.set(item.id, item);
        }
        return [...merged.values()];
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t`Suggestion failed`);
    } finally {
      setSuggesting(false);
    }
  };
  const setLineHeight = (
    line: BomLine,
    height: number | null,
    allBoxes = false
  ) => {
    const ids = new Set(line.sources.map((source) => source.regionId));
    change({
      ...plan,
      regions: plan.regions.map((item) =>
        (
          allBoxes
            ? item.shape === 'box' && item.disposition === 'included'
            : ids.has(item.id)
        )
          ? { ...item, height }
          : item
      ),
    });
  };
  const selectForEditing = (id: string) => {
    setSelected(id);
    setView('regions');
  };
  const exportList = async (kind: 'copy' | 'print') => {
    setError('');
    // Open during the click, before awaiting the server, to retain user activation.
    const popup =
      kind === 'print'
        ? window.open('', '_blank', 'width=1100,height=800')
        : null;
    if (kind === 'print' && !popup) {
      setError(t`Allow pop-ups to print the parts list.`);
      return;
    }
    if (popup) {
      popup.opener = null;
      popup.document.body.textContent = t`Preparing print view…`;
    }
    try {
      const { text, html } = await exportBuildPlan({
        data: {
          mapId,
          name,
          scale,
          regions: allRegions,
          sparePercent,
        },
      });
      if (kind === 'copy') {
        await navigator.clipboard.writeText(text);
        setStatus(t`Parts list copied`);
      } else if (popup && !popup.closed) {
        popup.document.open();
        popup.document.writeln(html);
        popup.document.close();
        popup.focus();
        popup.print();
      }
    } catch (cause) {
      popup?.close();
      setError(
        cause instanceof Error ? cause.message : t`Could not export parts list`
      );
    }
  };

  const placePiece = (pieceId: string, x: number, y: number) => {
    change({
      ...plan,
      pieces: plan.pieces.map((piece) =>
        piece.id === pieceId ? { ...piece, x, y } : piece
      ),
    });
  };
  const resizePiece = (
    pieceId: string,
    x: number,
    y: number,
    width: number,
    length: number
  ) => {
    change({
      ...plan,
      pieces: plan.pieces.map((piece) =>
        piece.id === pieceId ? { ...piece, x, y, width, length } : piece
      ),
    });
  };
  const addPiece = (assetId: string) => {
    const piece: BuildPiece = {
      id: ulid(),
      name: assetId.slice(0, 8),
      assetId,
      x: Math.floor(map.minX + map.width / 2),
      y: Math.floor(map.minY + map.height / 2),
      width: 1,
      length: 1,
      rotation: 0,
      scale: 1,
    };
    change({ ...plan, pieces: [...plan.pieces, piece] });
    setSelectedPieceId(piece.id);
    setMode('place');
  };
  const removePiece = (id: string) => {
    change({
      ...plan,
      pieces: plan.pieces.filter((piece) => piece.id !== id),
    });
    if (selectedPieceId === id) setSelectedPieceId(null);
  };
  const rotatePiece = (id: string, rotation: number) => {
    change({
      ...plan,
      pieces: plan.pieces.map((piece) =>
        piece.id === id ? { ...piece, rotation } : piece
      ),
    });
  };
  const exportStl = async () => {
    setError('');
    try {
      const blob = await buildPlanStlBlob(
        plan.regions,
        map,
        scale,
        { baseplate },
        plan.pieces,
        modelAssets
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${name || 'build-plan'}.stl`;
      anchor.click();
      URL.revokeObjectURL(url);
      setStatus('STL exported');
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not export the STL file'
      );
    }
  };

  return (
    <form.Form
      form={form}
      submitDisabled={
        !dirty || save.isPending || suggesting || latestVersion > plan.version
      }
      onKeyDown={(event) => {
        if (
          save.isPending ||
          !event.altKey ||
          (event.key !== '1' &&
            event.key !== '2' &&
            event.key !== '3' &&
            event.key !== '4')
        )
          return;
        event.preventDefault();
        setView(
          event.key === '1'
            ? 'regions'
            : event.key === '2'
              ? 'parts'
              : event.key === '3'
                ? '3d'
                : 'models'
        );
        setHovered([]);
      }}
      className='flex min-h-168 shrink-0 flex-col gap-3 min-[900px]:min-h-0 min-[900px]:flex-1 min-[900px]:shrink'>
      <div
        inert={save.isPending}
        className='flex min-h-0 flex-1 flex-col gap-3'>
        <div className='flex shrink-0 flex-wrap items-center justify-between gap-x-5 gap-y-2 border-y py-2'>
          <div className='flex flex-wrap items-center gap-x-3 gap-y-1'>
            <Label
              htmlFor={`${form.formId}-scale`}
              className='text-xs'>{t`Scale`}</Label>
            <div className='flex items-center gap-2'>
              <Input
                id={`${form.formId}-scale`}
                aria-describedby={`${form.formId}-scale-help`}
                className='h-8 w-20'
                type='number'
                min='0.01'
                max='10000'
                step='any'
                placeholder='—'
                value={plan.scale ?? ''}
                onChange={(event) =>
                  change({
                    ...plan,
                    scale:
                      event.target.value === ''
                        ? null
                        : event.target.valueAsNumber,
                  })
                }
              />
              <span className='text-xs text-muted-foreground'>{t`mm / cell`}</span>
            </div>
            <p
              id={`${form.formId}-scale-help`}
              className='hidden text-xs text-muted-foreground xl:block'>{t`Converts cells into real-world sizes.`}</p>
          </div>
        </div>
        <div
          className={cn(
            'grid min-h-0 flex-1 gap-3',
            view === '3d'
              ? 'grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]'
              : 'grid-cols-[minmax(0,1fr)] grid-rows-[minmax(130px,0.85fr)_minmax(0,1fr)] min-[900px]:grid-cols-[minmax(0,1fr)_minmax(360px,440px)] min-[900px]:grid-rows-[minmax(0,1fr)]'
          )}
        >
          <div className={view === '3d' ? 'hidden' : 'contents'}>
            <BuildRegionPreview
              map={map}
              regions={allRegions}
              regionNames={mapLabels}
              highlighted={hovered}
              onHover={setHovered}
              scale={scale}
              selected={selected}
              mode={mode}
              onModeChange={setMode}
              onSelect={setSelected}
              onUpdate={update}
              onError={setError}
              disabled={save.isPending}
              pieces={plan.pieces}
              selectedPieceId={selectedPieceId}
              onPlacePiece={placePiece}
              onResizePiece={resizePiece}
            />
          </div>
          <Tabs
            value={view}
            onValueChange={(value) => {
              setView(value);
              setHovered([]);
            }}
            className='min-h-0 gap-0 overflow-hidden rounded-lg border bg-card'>
            <div className='flex shrink-0 items-center gap-2 border-b p-2'>
              <TabsList className='w-full'>
                <TabsTrigger
                  value='regions'
                  aria-keyshortcuts='Alt+1'
                  title={t`Regions (Alt+1)`}>
                  <Layers className='size-3.5' />
                  {t`Regions`}
                  <span className='text-xs tabular-nums'>
                    {allRegions.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value='parts'
                  aria-keyshortcuts='Alt+2'
                  title={t`Parts list (Alt+2)`}>
                  <ListChecks className='size-3.5' />
                  {t`Parts list`}
                  <span className='text-xs tabular-nums'>{bom.parts}</span>
                </TabsTrigger>
                <TabsTrigger
                  value='3d'
                  aria-keyshortcuts='Alt+3'
                  title='3D view (Alt+3)'>
                  <Box className='size-3.5' />
                  3D view
                </TabsTrigger>
                <TabsTrigger
                  value='models'
                  aria-keyshortcuts='Alt+4'
                  title={t`Models (Alt+4)`}>
                  <Package className='size-3.5' />
                  {t`Models`}
                  <span className='text-xs tabular-nums'>
                    {plan.pieces.length}
                  </span>
                </TabsTrigger>
              </TabsList>
            </div>
            <BuildPlanRegions
              presentation={presentation}
              selected={selected}
              hovered={hovered}
              suggesting={suggesting}
              add={add}
              suggest={suggest}
              update={update}
              updateRegion={updateRegion}
              setShape={setShape}
              setSelected={setSelected}
              setHovered={setHovered}
              setConfirmRemove={setConfirmRemove}
            />
            <TabsContent value='3d' className='flex min-h-0 flex-col'>
              <BuildPlan3DView
                map={map}
                regions={allRegions}
                scale={scale}
                baseplate={baseplate}
                highlighted={hovered}
                selected={selected}
                regionNames={mapLabels}
                pieces={plan.pieces}
                modelAssets={modelAssets}
              />
            </TabsContent>
            <TabsContent value='models' className='flex min-h-0 flex-col gap-3 overflow-y-auto p-3'>
              <div className='flex items-center justify-between'>
                <p className='text-sm font-medium'>{t`Model assets`}</p>
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  disabled={save.isPending}
                  onClick={() => {
                    const input = document.createElement('input');
                    input.type = 'file';
                    input.accept = '.glb,.stl';
                    input.onchange = async () => {
                      const file = input.files?.[0];
                      if (!file) return;
                      try {
                        const formData = new FormData();
                        formData.append('file', file);
                        formData.append('folder', 'models');
                        formData.append('mapId', mapId);
                        const uploaded = await uploadAsset({ data: formData });
                        addPiece(uploaded.id);
                        await queryClient.invalidateQueries(
                          trpc.billOfMaterials.get.queryOptions({ mapId })
                        );
                      } catch (cause) {
                        setError(
                          cause instanceof Error
                            ? cause.message
                            : t`Upload failed`
                        );
                      }
                    };
                    input.click();
                  }}>
                  <Upload className='size-3.5' />
                  {t`Import model`}
                </Button>
              </div>
              <div className='space-y-1'>
                {Object.values(modelAssets).map((asset) => (
                  <div
                    key={asset.id}
                    className='flex items-center justify-between rounded-md border px-2 py-1.5'>
                    <span className='truncate text-sm'>{asset.id.slice(0, 8)}</span>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      className='h-7 px-2 text-xs'
                      onClick={() => addPiece(asset.id)}>
                      <Box className='size-3.5' />
                      {t`Place`}
                    </Button>
                  </div>
                ))}
                {Object.keys(modelAssets).length === 0 && (
                  <p className='text-sm text-muted-foreground'>
                    {t`No models yet. Import a GLB or STL file.`}
                  </p>
                )}
              </div>
              <div>
                <p className='mb-2 text-sm font-medium'>{t`Placed pieces`}</p>
                <div className='space-y-1'>
                  {plan.pieces.map((piece) => (
                    <div
                      key={piece.id}
                      className={cn(
                        'flex items-center justify-between rounded-md border px-2 py-1.5',
                        piece.id === selectedPieceId && 'bg-accent'
                      )}
                      onClick={() => {
                        setSelectedPieceId(piece.id);
                        setMode('place');
                      }}>
                      <span className='truncate text-sm'>{piece.name}</span>
                      <span className='flex items-center gap-1'>
                        <span className='text-xs text-muted-foreground tabular-nums'>
                          {piece.x}, {piece.y} ({piece.width}×{piece.length})
                        </span>
                        <Button
                          type='button'
                          size='sm'
                          variant='ghost'
                          className='h-7 w-7 p-0'
                          onClick={(e) => {
                            e.stopPropagation();
                            removePiece(piece.id);
                          }}>
                          <Trash2 className='size-3.5' />
                        </Button>
                      </span>
                    </div>
                  ))}
                  {plan.pieces.length === 0 && (
                    <p className='text-sm text-muted-foreground'>
                      {t`No pieces placed yet.`}
                    </p>
                  )}
                  {selectedPieceId &&
                    plan.pieces.some((p) => p.id === selectedPieceId) && (
                      <div className='mt-2 rounded-md border p-2'>
                        <label className='mb-1 block text-xs font-medium'>
                          {t`Rotation (°)`}{' '}
                          {plan.pieces.find((p) => p.id === selectedPieceId)
                            ?.rotation ?? 0}
                        </label>
                        <input
                          type='range'
                          min={0}
                          max={360}
                          step={5}
                          value={
                            plan.pieces.find((p) => p.id === selectedPieceId)
                              ?.rotation ?? 0
                          }
                          onChange={(e) =>
                            rotatePiece(
                              selectedPieceId,
                              Number(e.target.value)
                            )
                          }
                          className='w-full'
                        />
                      </div>
                    )}
                </div>
              </div>
            </TabsContent>
            <BuildPlanParts
              presentation={presentation}
              selected={selected}
              hovered={hovered}
              sparePercent={sparePercent}
              setSparePercent={setSparePercent}
              setHovered={setHovered}
              selectForEditing={selectForEditing}
              setLineHeight={setLineHeight}
              onManageRegions={() => setView('regions')}
              scaleInputId={`${form.formId}-scale`}
            />
            {attentionCount > 0 && (
              <button
                type='button'
                className='flex shrink-0 items-center gap-2 border-t bg-amber-500/5 px-3 py-2 text-left text-xs text-warning'
                onClick={() => {
                  const first = allRegions.find((item) => !!warnings(item));
                  if (first) selectForEditing(first.id);
                }}>
                <AlertTriangle className='size-3.5 shrink-0' />
                {t`${attentionCount} regions need attention`}
                <span className='ml-auto underline'>{t`View`}</span>
              </button>
            )}
          </Tabs>
        </div>
      </div>
      {latestVersion > plan.version && (
        <p
          role='alert'
          className='shrink-0 text-xs text-warning'>{t`Plan changed. Reopen before saving.`}</p>
      )}
      {error && (
        <p
          role='alert'
          className='max-h-16 shrink-0 overflow-y-auto text-xs text-destructive'>
          {error}
        </p>
      )}
      <footer className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-t pt-3'>
        <div className='min-w-0'>
          <p
            role='status'
            aria-live='polite'
            aria-atomic='true'
            className='text-sm font-semibold tabular-nums'>
            {t`Total parts: ${bom.parts}`}
            <span className='ml-2 text-xs font-normal text-muted-foreground'>{t`${bom.regionCount} regions included`}</span>
          </p>
          {status && (
            <p role='status' className='mt-1 text-xs text-muted-foreground'>
              {status}
            </p>
          )}
        </div>
        <div className='flex flex-wrap items-center gap-2'>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={!bom.parts || save.isPending}>
                <Download className='size-3.5' />
                {t`Export`}
                <ChevronDown className='size-3' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end'>
              <DropdownMenuItem onClick={() => exportList('copy')}>
                <Clipboard />
                {t`Copy as text`}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => exportList('print')}>
                <Printer />
                {t`Print parts list`}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuCheckboxItem
                checked={baseplate}
                onCheckedChange={setBaseplate}>
                Baseplate
              </DropdownMenuCheckboxItem>
              <DropdownMenuItem onClick={exportStl}>
                <Box />
                Export 3D (STL)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={save.isPending}
            onClick={onClose}>{t`Close`}</Button>
          <form.SubmitButton
            disabled={!dirty || suggesting || latestVersion > plan.version}
            loading={save.isPending}>
            {dirty && !save.isPending && (
              <span className='size-1.5 rounded-full bg-current' />
            )}
            {save.isPending
              ? t`Saving…`
              : dirty
                ? t`Save changes`
                : t`No changes`}
          </form.SubmitButton>
        </div>
      </footer>
      <BlockerDialog
        open={!!confirmRegion}
        className='max-w-sm'
        title={t`Remove region?`}
        description={t`Remove ${confirmRegion?.name} and its outline?`}
        confirmLabel={t`Remove region`}
        destructive
        onCancel={() => setConfirmRemove(null)}
        onProceed={() => {
          if (confirmRegion) removeRegion(confirmRegion.id);
        }}
      />
    </form.Form>
  );
}
