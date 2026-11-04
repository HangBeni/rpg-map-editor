import { useLingui } from '@lingui/react/macro';
import { Check, Plus, Sparkles } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TabsContent } from '@/components/ui/tabs';
import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import { cn } from '@/utils';
import { getBuildRegionColor, shapes } from '@/utils/bill-of-materials';

import { HeightInput } from './bill-of-materials-height-input';
import { RegionRow } from './bill-of-materials-region-row';
import { ShapeIcon } from './bill-of-materials-shape-icon';
import { BuildPieceIllustration } from './build-piece-illustration';
import type { BuildPlanPresentation } from './use-build-plan-presentation';

export function BuildPlanRegions({
  presentation,
  selected,
  hovered,
  suggesting,
  add,
  suggest,
  update,
  updateRegion,
  setShape,
  setSelected,
  setHovered,
  setConfirmRemove,
}: {
  presentation: BuildPlanPresentation;
  selected: string | null;
  hovered: string[];
  suggesting: boolean;
  add: () => void;
  suggest: () => Promise<void>;
  update: (patch: Partial<BuildRegion>) => void;
  updateRegion: (id: string, patch: Partial<BuildRegion>) => void;
  setShape: (shape: BuildRegion['shape']) => void;
  setSelected: (id: string | null) => void;
  setHovered: (ids: string[]) => void;
  setConfirmRemove: (id: string) => void;
}) {
  const { t } = useLingui();
  const {
    allRegions,
    regionNames,
    partLabel,
    format,
    shapeLabel,
    regionSize,
    warnings,
    regionList,
    reviewList,
    scale,
  } = presentation;
  const region = allRegions.find((item) => item.id === selected);
  const selectedPart = selected
    ? presentation.partsByRegion.get(selected)
    : undefined;
  return (
    <TabsContent value='regions' className='min-h-0 overflow-y-auto p-3'>
      <div className='mb-3 space-y-2'>
        <div className='flex flex-wrap gap-2'>
          <Button type='button' size='sm' onClick={add}>
            <Plus className='size-3.5' />
            {t`Add region`}
          </Button>
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={suggesting}
            onClick={suggest}>
            <Sparkles className='size-3.5' />
            {suggesting ? t`Scanning…` : t`Suggest regions`}
          </Button>
        </div>
        <p className='text-xs text-muted-foreground'>{t`Review suggestions before including.`}</p>
      </div>
      {region && (
        <section
          className='mb-3 space-y-3 rounded-md border bg-muted/30 p-3'
          aria-label={t`Edit selected region`}>
          <div className='flex items-center gap-2'>
            <span
              className='size-3 shrink-0 rounded-sm'
              style={{
                backgroundColor: getBuildRegionColor(region.id),
              }}
            />
            <Input
              aria-label={t`Region name`}
              className='h-8 font-medium'
              maxLength={100}
              value={region.name}
              onChange={(event) => update({ name: event.target.value })}
            />
          </div>
          <div className='flex items-center gap-3 rounded-md bg-background/70 p-2'>
            <BuildPieceIllustration
              region={region}
              scale={scale}
              label={partLabel(region.shape)}
            />
            <div className='min-w-0 space-y-1'>
              <p className='text-sm font-semibold'>
                {selectedPart
                  ? `${selectedPart.line.code} · ${partLabel(region.shape)} × ${format(selectedPart.quantity)}`
                  : partLabel(region.shape)}
              </p>
              <p className='text-xs text-muted-foreground'>
                {regionSize(region)}
              </p>
              {!selectedPart && (
                <p className='text-xs text-warning'>{t`Not included`}</p>
              )}
            </div>
          </div>
          <div
            className='grid grid-cols-1 gap-1.5 sm:grid-cols-2'
            role='group'
            aria-label={t`Shape`}>
            {shapes.map((shape) => (
              <Button
                key={shape}
                type='button'
                variant={region.shape === shape ? 'secondary' : 'outline'}
                size='sm'
                aria-pressed={region.shape === shape}
                onClick={() => setShape(shape)}>
                <ShapeIcon shape={shape} className='size-3.5' />
                {shapeLabel(shape)}
              </Button>
            ))}
          </div>
          {region.shape === 'box' && (
            <Label className='flex items-center justify-between gap-2 text-xs'>
              {t`Height (cm)`}
              <HeightInput
                key={region.id}
                height={region.height}
                label={t`Height (cm)`}
                onChange={(height) => update({ height })}
              />
            </Label>
          )}
          {region.reason && (
            <p className='text-xs text-muted-foreground'>{region.reason}</p>
          )}
          {region.disposition === 'review' && (
            <div className='flex gap-2'>
              <Button
                type='button'
                size='sm'
                onClick={() => update({ disposition: 'included' })}>
                <Check className='size-3.5' />
                {t`Include`}
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={() =>
                  update({ disposition: 'excluded' })
                }>{t`Exclude`}</Button>
            </div>
          )}
        </section>
      )}
      {!allRegions.length && (
        <p className='py-6 text-center text-sm text-muted-foreground'>{t`No regions. Add a region to begin.`}</p>
      )}
      {[regionList, reviewList].map(
        (list, index) =>
          list.length > 0 && (
            <section key={index} className='mb-3'>
              <h3 className='mb-1 flex items-center gap-2 text-xs font-medium text-muted-foreground'>
                {index === 0 ? t`Regions` : t`Awaiting review`}
                <Badge variant='secondary'>{list.length}</Badge>
              </h3>
              <div
                className={cn(
                  'divide-y',
                  index === 1 && 'rounded-md border border-amber-500/40 p-1'
                )}>
                {list.map((item) => (
                  <RegionRow
                    key={item.id}
                    region={item}
                    name={regionNames.get(item.id)!}
                    shape={shapeLabel(item.shape)}
                    size={regionSize(item)}
                    warning={warnings(item)}
                    selected={selected === item.id}
                    highlighted={hovered.includes(item.id)}
                    onSelect={() =>
                      setSelected(selected === item.id ? null : item.id)
                    }
                    onInclude={(included) =>
                      updateRegion(item.id, {
                        disposition: included ? 'included' : 'excluded',
                      })
                    }
                    onRemove={() => setConfirmRemove(item.id)}
                    onHover={(active) => setHovered(active ? [item.id] : [])}
                  />
                ))}
              </div>
            </section>
          )
      )}
    </TabsContent>
  );
}
