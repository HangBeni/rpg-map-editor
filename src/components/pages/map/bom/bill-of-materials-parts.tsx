import { useLingui } from '@lingui/react/macro';
import { AlertTriangle, ListChecks } from 'lucide-react';
import { Fragment } from 'react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
} from '@/components/ui/table';
import { TabsContent } from '@/components/ui/tabs';
import { cn } from '@/utils';
import {
  getBuildRegionColor,
  shapes,
  type BomLine,
} from '@/utils/bill-of-materials';

import { HeightInput } from './bill-of-materials-height-input';
import { ShapeIcon } from './bill-of-materials-shape-icon';
import { BuildPieceIllustration } from './build-piece-illustration';
import type { BuildPlanPresentation } from './use-build-plan-presentation';

export function BuildPlanParts({
  presentation,
  selected,
  hovered,
  sparePercent,
  setSparePercent,
  setHovered,
  selectForEditing,
  setLineHeight,
  onManageRegions,
  scaleInputId,
}: {
  presentation: BuildPlanPresentation;
  selected: string | null;
  hovered: string[];
  sparePercent: number;
  setSparePercent: (percent: number) => void;
  setHovered: (ids: string[]) => void;
  selectForEditing: (id: string) => void;
  setLineHeight: (
    line: BomLine,
    height: number | null,
    allBoxes?: boolean
  ) => void;
  onManageRegions: () => void;
  scaleInputId: string;
}) {
  const { t } = useLingui();
  const {
    allRegions,
    bom,
    regionNames,
    regionsById,
    scale,
    dimensions,
    partLabel,
    shapeLabel,
    format,
    reviewList,
  } = presentation;
  const region = allRegions.find((item) => item.id === selected);
  const selectedPart = selected
    ? presentation.partsByRegion.get(selected)
    : undefined;
  const areaLabel =
    scale === null
      ? `${format(bom.footprintCells)} ${t`cells`}`
      : `${format((bom.footprintCells * scale * scale) / 100)} cm²`;
  return (
    <TabsContent value='parts' className='min-h-0 overflow-y-auto'>
      <div className='space-y-3 p-3'>
        {selectedPart && region && (
          <p className='rounded-md border bg-secondary/40 px-3 py-2 text-xs'>
            <strong>{selectedPart.line.code}</strong>{' '}
            {t`For ${region.name}: ${selectedPart.quantity} required`}
          </p>
        )}
        <div className='flex items-center justify-between gap-2'>
          <p className='text-xs text-muted-foreground'>{t`${bom.regionCount} regions included`}</p>
          <Label className='flex items-center gap-2 text-xs'>
            {t`Spare allowance`}
            <Select
              value={String(sparePercent)}
              onValueChange={(value) => setSparePercent(Number(value))}>
              <SelectTrigger
                size='sm'
                className='w-20'
                aria-label={t`Spare allowance`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[0, 5, 10, 15].map((percent) => (
                  <SelectItem key={percent} value={String(percent)}>
                    {percent}%
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Label>
        </div>
        {scale === null && (
          <button
            type='button'
            className='block w-full rounded-md border border-dashed p-2 text-left text-xs text-muted-foreground hover:bg-muted'
            onClick={() =>
              document.getElementById(scaleInputId)?.focus()
            }>{t`Set scale for dimensions.`}</button>
        )}
        {reviewList.length > 0 && (
          <button
            type='button'
            className='flex w-full items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 p-2 text-left text-xs text-amber-700 dark:text-amber-400'
            onClick={() => selectForEditing(reviewList[0]!.id)}>
            <AlertTriangle className='size-3.5 shrink-0' />
            <span>
              {t`${reviewList.length} regions awaiting review are not counted.`}{' '}
              <span className='underline'>{t`Review regions`}</span>
            </span>
          </button>
        )}
      </div>
      {!bom.lines.length && (
        <div className='space-y-3 px-6 py-8 text-center'>
          <ListChecks className='mx-auto size-7 text-muted-foreground' />
          <p className='text-sm font-medium'>{t`No parts`}</p>
          <p className='text-xs text-muted-foreground'>
            {t`Add or include a region.`}
          </p>
          <Button
            type='button'
            size='sm'
            variant='outline'
            onClick={() => onManageRegions()}>{t`Manage regions`}</Button>
        </div>
      )}
      {bom.lines.length > 0 && (
        <div className='overflow-x-auto'>
          <Table className='w-full text-left text-xs [&_td]:align-top [&_td]:whitespace-normal [&_th]:h-auto [&_th]:whitespace-normal'>
            <TableCaption className='sr-only'>{t`Parts grouped by type and dimensions`}</TableCaption>
            <TableHeader className='border-y bg-muted/60 text-muted-foreground'>
              <TableRow>
                <TableHead
                  scope='col'
                  className='px-3 py-2 font-medium'>{t`Part / dimensions`}</TableHead>
                <TableHead
                  scope='col'
                  className='px-2 py-2 text-right font-medium'>{t`Qty`}</TableHead>
                {sparePercent > 0 && (
                  <TableHead
                    scope='col'
                    className='px-3 py-2 text-right font-medium'>{t`Buy`}</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {shapes.map((shape) => (
                <Fragment key={shape}>
                  {bom.lines
                    .filter((line) => line.shape === shape)
                    .map((line, index) => {
                      const size = dimensions(line);
                      const active = line.sources.some(
                        (source) =>
                          source.regionId === selected ||
                          hovered.includes(source.regionId)
                      );
                      return (
                        <Fragment
                          key={`${shape}:${line.sources.map((source) => source.regionId).join(':')}`}>
                          {index === 0 && (
                            <TableRow className='border-b bg-muted/30'>
                              <TableHead
                                scope='rowgroup'
                                colSpan={sparePercent > 0 ? 3 : 2}
                                className='px-3 py-2 font-medium'>
                                <span className='flex items-center gap-2'>
                                  <ShapeIcon
                                    shape={shape}
                                    className='size-3.5'
                                  />
                                  {shapeLabel(shape)}
                                </span>
                              </TableHead>
                            </TableRow>
                          )}
                          <TableRow
                            className={cn(
                              'border-b align-top transition-colors',
                              active && 'bg-accent'
                            )}
                            onMouseEnter={() =>
                              setHovered(
                                line.sources.map((source) => source.regionId)
                              )
                            }
                            onMouseLeave={() => setHovered([])}>
                            <TableCell className='space-y-2 px-3 py-3'>
                              <div className='flex items-start gap-2'>
                                <BuildPieceIllustration
                                  region={regionsById.get(
                                    line.sources[0]!.regionId
                                  )!}
                                  scale={scale}
                                  label={partLabel(shape)}
                                />
                                <div className='min-w-0 space-y-1'>
                                  <p className='font-medium'>
                                    <span className='mr-1.5 rounded border px-1 py-0.5 text-[10px]'>
                                      {line.code}
                                    </span>
                                    {partLabel(shape)}
                                  </p>
                                  {size.cm && (
                                    <p className='font-medium tabular-nums'>
                                      {size.cm}
                                    </p>
                                  )}
                                  {size.area && (
                                    <p className='font-medium tabular-nums'>
                                      {size.area}
                                    </p>
                                  )}
                                  {size.perimeter && (
                                    <p className='font-medium tabular-nums'>
                                      {size.perimeter}
                                    </p>
                                  )}
                                  {!size.cm && (
                                    <p className='text-muted-foreground tabular-nums'>
                                      {size.cells}
                                    </p>
                                  )}
                                </div>
                              </div>
                              {shape === 'box' && (
                                <div className='flex flex-wrap items-center gap-2'>
                                  <HeightInput
                                    height={line.height}
                                    label={t`Height in centimetres for ${partLabel(shape)}`}
                                    onChange={(height) =>
                                      setLineHeight(line, height)
                                    }
                                  />
                                  <span className='text-muted-foreground'>{t`cm high`}</span>
                                  {line.height !== null && (
                                    <button
                                      type='button'
                                      className='text-xs underline underline-offset-2'
                                      onClick={() =>
                                        setLineHeight(line, line.height, true)
                                      }>{t`Apply to all included boxes`}</button>
                                  )}
                                </div>
                              )}
                              <div className='space-y-1'>
                                <p className='text-[10px] text-muted-foreground'>{t`Used in`}</p>
                                <div className='flex flex-wrap gap-1'>
                                  {line.sources.map((source) => (
                                    <button
                                      key={source.regionId}
                                      type='button'
                                      aria-pressed={
                                        selected === source.regionId
                                      }
                                      className={cn(
                                        'flex max-w-full items-center gap-1.5 rounded border px-1.5 py-1 text-left hover:bg-background focus-visible:outline-2 focus-visible:outline-ring',
                                        selected === source.regionId &&
                                          'border-ring bg-background'
                                      )}
                                      onClick={() =>
                                        selectForEditing(source.regionId)
                                      }
                                      onFocus={() =>
                                        setHovered([source.regionId])
                                      }
                                      onBlur={() => setHovered([])}>
                                      <span
                                        className='size-2 shrink-0 rounded-sm'
                                        style={{
                                          backgroundColor: getBuildRegionColor(
                                            source.regionId
                                          ),
                                        }}
                                      />
                                      <span className='truncate'>
                                        {regionNames.get(source.regionId)}
                                      </span>
                                      <span className='text-muted-foreground tabular-nums'>
                                        ({source.quantity})
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className='px-2 py-3 text-right text-base font-semibold whitespace-nowrap tabular-nums'>
                              × {format(line.quantity)}
                            </TableCell>
                            {sparePercent > 0 && (
                              <TableCell className='px-3 py-3 text-right tabular-nums'>
                                {format(line.recommended)}
                              </TableCell>
                            )}
                          </TableRow>
                        </Fragment>
                      );
                    })}
                </Fragment>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className='border-t bg-muted/60 font-semibold'>
                <TableHead
                  scope='row'
                  className='px-3 py-3'>{t`Total parts`}</TableHead>
                <TableCell className='px-2 py-3 text-right tabular-nums'>
                  {format(bom.parts)}
                </TableCell>
                {sparePercent > 0 && (
                  <TableCell className='px-3 py-3 text-right tabular-nums'>
                    {format(bom.recommended)}
                  </TableCell>
                )}
              </TableRow>
            </TableFooter>
          </Table>
          <div className='space-y-2 p-3 text-xs text-muted-foreground'>
            <p>{t`Region area: ${areaLabel}`}</p>
            {scale !== null && bom.boundaryPieces > 0 && (
              <p>{t`Area boundary length: ${format((bom.boundaryPieces * scale) / 10)} cm`}</p>
            )}
          </div>
        </div>
      )}
    </TabsContent>
  );
}
