import { useLingui } from '@lingui/react/macro';
import { Eraser, Grid2X2, Layers, Plus, X } from 'lucide-react';
import { memo, useId, useRef } from 'react';

import { ShapeIcon } from '@/components/pages/map/bom/shape-icon';
import {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useIsMobile } from '@/hooks/use-mobile';
import { getShapeLabel, shapes } from '@/utils/bill-of-materials';
import {
  DRAW_SIZE,
  MAX_SEARCH_PARTS,
  type BomFilters,
  type SearchPart,
} from '@/utils/schemas/bom-search';

function Drawing({
  rows,
  onChange,
}: {
  rows: number[];
  onChange: (rows: number[]) => void;
}) {
  const { t } = useLingui();
  const isMobile = useIsMobile();
  const brush = useRef(false);
  const hasDrawing = rows.some((row) => row !== 0);
  function paint(x: number, y: number, fill: boolean) {
    const next = Array.from({ length: DRAW_SIZE }, (_, i) => rows[i] ?? 0);
    const row = next[y]!;
    next[y] = fill ? row | (1 << x) : row & ~(1 << x);
    if (row !== next[y]) onChange(next);
  }
  const editor = (
    <>
      <div
        data-footprint-picker='true'
        className='flex items-center justify-between gap-2'>
        <span className='text-sm font-semibold'>{t`Sketch`}</span>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          aria-label={t`Clear`}
          title={t`Clear`}
          disabled={!hasDrawing}
          onClick={() => onChange([])}>
          <Eraser aria-hidden />
        </Button>
      </div>
      <div className='grid w-full touch-none grid-cols-10 gap-px overflow-hidden rounded-md border bg-border'>
        {Array.from({ length: DRAW_SIZE ** 2 }, (_, i) => {
          const x = i % DRAW_SIZE,
            y = Math.floor(i / DRAW_SIZE),
            filled = !!((rows[y] ?? 0) & (1 << x));
          return (
            <button
              key={i}
              type='button'
              aria-label={t`Cell ${x + 1}, ${y + 1}`}
              aria-pressed={filled}
              className={`aspect-square focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-ring ${filled ? 'bg-primary' : 'bg-background hover:bg-muted'}`}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                if (e.currentTarget.hasPointerCapture(e.pointerId))
                  e.currentTarget.releasePointerCapture(e.pointerId);
                brush.current = !filled;
                paint(x, y, !filled);
              }}
              onPointerEnter={(e) => {
                if (e.buttons === 1) paint(x, y, brush.current);
              }}
              onClick={(e) => {
                if (e.detail === 0) paint(x, y, !filled);
              }}
            />
          );
        })}
      </div>
      <p className='text-xs leading-relaxed text-muted-foreground'>{t`Size and rotation can vary.`}</p>
    </>
  );
  if (!isMobile)
    return <div className='w-full max-w-72 space-y-2'>{editor}</div>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          size='sm'
          variant='outline'
          aria-label={t`Sketch`}
          title={t`Sketch`}
          className='size-9 px-2'>
          {hasDrawing ? (
            <svg
              aria-hidden
              viewBox={`0 0 ${DRAW_SIZE} ${DRAW_SIZE}`}
              className='size-5 fill-current text-primary'
              shapeRendering='crispEdges'>
              {rows.map((row, y) =>
                Array.from({ length: DRAW_SIZE }, (_, x) =>
                  row & (1 << x) ? (
                    <rect key={x} x={x} y={y} width={1} height={1} />
                  ) : null
                )
              )}
            </svg>
          ) : (
            <Grid2X2 aria-hidden className='size-5' />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        sideOffset={8}
        collisionPadding={12}
        aria-label={t`Sketch`}
        className='w-80 space-y-3 p-3 motion-reduce:animate-none'>
        {editor}
      </PopoverContent>
    </Popover>
  );
}

export const BomFilterPanel = memo(function BomFilterPanel({
  filters,
  onChange,
  valid,
}: {
  filters: BomFilters;
  onChange: (value: BomFilters) => void;
  valid: boolean;
}) {
  const { t, i18n } = useLingui();
  const formId = useId();
  function update(i: number, patch: Partial<SearchPart>) {
    onChange({
      ...filters,
      parts: filters.parts.map((p, j) => (j === i ? { ...p, ...patch } : p)),
    });
  }
  return (
    <Accordion
      type='single'
      collapsible
      defaultValue='parts'
      className='@container min-w-0 rounded-lg border-x border-t bg-background/40'>
      <AccordionItem value='parts' className='border-b-0'>
        <div className='flex flex-wrap items-center justify-between gap-x-5 gap-y-1 px-3 py-2'>
          <AccordionTrigger className='items-center gap-2 py-1.5 transition-none'>
            <span className='flex items-center gap-2'>
              <Layers aria-hidden className='size-4 text-muted-foreground' />
              {t`Building blocks`}
              <Badge variant='secondary'>{filters.parts.length}</Badge>
            </span>
          </AccordionTrigger>
          <div className='flex flex-wrap items-center gap-x-5 gap-y-2 py-1 text-sm'>
            <label className='flex items-center gap-2'>
              {t`Partial`}
              <Switch
                aria-label={t`Full build`}
                checked={filters.mode === 'full'}
                onCheckedChange={(full) =>
                  onChange({ ...filters, mode: full ? 'full' : 'partial' })
                }
              />
              {t`Full build`}
            </label>
            <label className='flex items-center gap-2'>
              <Checkbox
                aria-label={t`Include maps with 3D models`}
                checked={filters.includeModelMaps}
                onCheckedChange={(v) =>
                  onChange({ ...filters, includeModelMaps: v === true })
                }
              />
              {t`Include 3D maps`}
            </label>
          </div>
        </div>
        <AccordionContent className='px-3 pt-1 pb-2'>
          <div className='grid grid-cols-1 gap-x-6 gap-y-3 overflow-clip p-1 lg:grid-cols-[repeat(auto-fill,minmax(min(100%,32rem),1fr))]'>
            {filters.parts.map((part, i) => (
              <fieldset
                key={i}
                className='relative grid min-w-0 grid-cols-1 items-start gap-2 py-3 before:pointer-events-none before:absolute before:inset-x-0 before:-top-1.5 before:h-px before:bg-border lg:grid-cols-[minmax(0,1fr)_minmax(0,15rem)] lg:gap-x-4 lg:after:pointer-events-none lg:after:absolute lg:after:inset-y-0 lg:after:-inset-s-3 lg:after:w-px lg:after:bg-border'>
                <legend className='sr-only'>{t`Block ${i + 1}`}</legend>
                <span
                  aria-hidden
                  className='col-span-full pr-10 text-sm font-medium'>{t`Block ${i + 1}`}</span>
                <div className='grid min-w-0 gap-2'>
                  <div className='min-w-0 space-y-1'>
                    <Label
                      htmlFor={`${formId}-shape-${i}`}
                      className='text-xs'>{t`Shape`}</Label>
                    <Select
                      value={part.shape}
                      onValueChange={(shape) =>
                        update(i, { shape: shape as SearchPart['shape'] })
                      }>
                      <SelectTrigger
                        id={`${formId}-shape-${i}`}
                        className='w-full'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {shapes.map((shape) => (
                          <SelectItem key={shape} value={shape}>
                            <ShapeIcon shape={shape} />
                            {getShapeLabel(shape, i18n)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <label className='grid min-w-0 gap-1 text-xs font-medium'>
                    {t`On hand`}
                    <Input
                      type='number'
                      className='w-full'
                      min={0}
                      max={100000}
                      step={1}
                      value={
                        Number.isFinite(part.quantity) ? part.quantity : ''
                      }
                      onChange={(e) =>
                        update(i, { quantity: e.target.valueAsNumber })
                      }
                    />
                  </label>
                </div>
                <Drawing
                  rows={part.drawing ?? []}
                  onChange={(drawing) =>
                    update(i, {
                      drawing: drawing.some((n) => n) ? drawing : undefined,
                    })
                  }
                />
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  className='absolute top-0 right-0 size-8 text-muted-foreground'
                  aria-label={t`Remove block ${i + 1}`}
                  onClick={() =>
                    onChange({
                      ...filters,
                      parts: filters.parts.filter((_, j) => j !== i),
                    })
                  }>
                  <X className='size-4' />
                </Button>
              </fieldset>
            ))}
          </div>
          <Button
            className='my-1'
            size='sm'
            variant='outline'
            disabled={filters.parts.length >= MAX_SEARCH_PARTS}
            onClick={() =>
              onChange({
                ...filters,
                parts: [
                  ...filters.parts,
                  {
                    shape: 'flat',
                    quantity: 1,
                  },
                ],
              })
            }>
            <Plus />
            {t`Add block`}
          </Button>
        </AccordionContent>
      </AccordionItem>
      {!valid && (
        <p
          role='alert'
          className='px-3 pb-2 text-sm text-destructive'>{t`Enter a whole quantity between 0 and 100,000.`}</p>
      )}
    </Accordion>
  );
});
