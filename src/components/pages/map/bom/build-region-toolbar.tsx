import { useLingui } from '@lingui/react/macro';
import {
  Box,
  Eraser,
  Map as MapIcon,
  Minus,
  MousePointer2,
  PenTool,
  Plus,
  Redo2,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import type { BuildRegion } from '@/db/schemas/map-build-plan/validation';
import { cn } from '@/utils';
import { getBuildRegionColor } from '@/utils/bill-of-materials';
import { MAP_CELL_SIZE } from '@/utils/map-grid';

import type { BuildMode } from './build-region-preview';

export function BuildRegionToolbar({
  region,
  regions,
  regionNames,
  mode,
  onModeChange,
  onSelect,
  showTiles,
  setShowTiles,
  zoom,
  setZoom,
  undoCount,
  redoCount,
  disabled,
  onUndo,
  onRedo,
  canPlace,
}: {
  region: BuildRegion | undefined;
  regions: BuildRegion[];
  regionNames: Map<string, string>;
  mode: BuildMode;
  onModeChange: (mode: BuildMode) => void;
  onSelect: (id: string | null) => void;
  showTiles: boolean;
  setShowTiles: (show: boolean) => void;
  zoom: number;
  setZoom: (zoom: number) => void;
  undoCount: number;
  redoCount: number;
  disabled: boolean;
  onUndo: (event: Event) => void;
  onRedo: (event: Event) => void;
  canPlace?: boolean;
}) {
  const { t } = useLingui();
  return (
    <div className='flex shrink-0 flex-wrap items-center gap-1 rounded-lg border bg-card p-1.5'>
      <div
        role='group'
        aria-label={t`Map tools`}
        className='flex flex-wrap items-center gap-0.5 rounded-lg bg-muted p-0.5'>
        <ModeButton
          icon={<MousePointer2 className='size-3.5' />}
          label={t`Select`}
          shortcut='S'
          active={mode === 'select'}
          onClick={() => onModeChange('select')}
          tooltip={t`Select a region (S)`}
        />
        <ModeButton
          icon={<PenTool className='size-3.5' />}
          label={t`Draw`}
          shortcut='D'
          active={mode === 'draw'}
          disabled={!region}
          onClick={() => onModeChange('draw')}
          tooltip={
            region
              ? t`Add cells to ${region.name} (D)`
              : t`Select a region first`
          }
        />
        <ModeButton
          icon={<Eraser className='size-3.5' />}
          label={t`Erase`}
          shortcut='E'
          active={mode === 'remove'}
          disabled={!region}
          onClick={() => onModeChange('remove')}
          tooltip={
            region
              ? t`Remove cells from ${region.name} (E)`
              : t`Select a region first`
          }
        />
        {canPlace && (
          <ModeButton
            icon={<Box className='size-3.5' />}
            label={t`Place`}
            shortcut='P'
            active={mode === 'place'}
            onClick={() => onModeChange('place')}
            tooltip={t`Place the selected model (P)`}
          />
        )}
      </div>
      <div
        role='group'
        aria-label={t`History`}
        className='flex items-center gap-0.5 rounded-lg bg-muted p-0.5'>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-7 gap-1.5 px-2.5 text-xs'
              aria-label={t`Undo`}
              disabled={disabled || undoCount === 0}
              onClick={(e) => onUndo(e.nativeEvent)}>
              <Undo2 className='size-3.5' />
              <kbd className='rounded-xs border border-border bg-background/60 px-1 font-sans text-[10px] text-muted-foreground'>
                ⌘Z
              </kbd>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t`Undo (Ctrl/Cmd+Z)`}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-7 gap-1.5 px-2.5 text-xs'
              aria-label={t`Redo`}
              disabled={disabled || redoCount === 0}
              onClick={(e) => onRedo(e.nativeEvent)}>
              <Redo2 className='size-3.5' />
              <kbd className='rounded-xs border border-border bg-background/60 px-1 font-sans text-[10px] text-muted-foreground'>
                ⇧⌘Z
              </kbd>
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t`Redo (Ctrl/Cmd+Shift+Z)`}</TooltipContent>
        </Tooltip>
      </div>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type='button'
            size='sm'
            variant='ghost'
            className='h-7 px-2 text-xs'>{t`Legend`}</Button>
        </PopoverTrigger>
        <PopoverContent align='start' className='space-y-3 text-xs'>
          <p className='font-medium'>{t`Build regions`}</p>
          <p>{t`Thick: selected. Dashed: review or excluded. Faded: excluded.`}</p>
          <p className='text-muted-foreground'>{t`Tile letters: map content. Labels: regions.`}</p>
          <div className='max-h-40 space-y-2 overflow-y-auto'>
            {regions.map((item) => (
              <button
                key={item.id}
                type='button'
                className='flex w-full items-center gap-2 rounded-sm text-left focus-visible:outline-2 focus-visible:outline-ring'
                onClick={() => onSelect(item.id)}>
                <span
                  className='size-2.5 shrink-0 rounded-sm'
                  style={{ backgroundColor: getBuildRegionColor(item.id) }}
                />
                <span className='truncate'>{regionNames.get(item.id)}</span>
              </button>
            ))}
          </div>
        </PopoverContent>
      </Popover>
      <div className='ml-auto flex items-center gap-0.5'>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type='button'
              size='icon'
              className='size-8'
              aria-label={t`Toggle map tiles`}
              aria-pressed={showTiles}
              variant={showTiles ? 'secondary' : 'ghost'}
              onClick={() => setShowTiles(!showTiles)}>
              <MapIcon className='size-3.5' />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t`Show or hide map tiles`}</TooltipContent>
        </Tooltip>
        <Separator className='mx-1 h-4' orientation='vertical' />
        <Button
          type='button'
          size='icon'
          className='size-8'
          aria-label={t`Zoom out`}
          variant='ghost'
          disabled={zoom <= 12}
          onClick={() => setZoom(Math.max(12, zoom - 8))}>
          <Minus className='size-3.5' />
        </Button>
        <span className='px-1 text-xs text-muted-foreground tabular-nums'>
          {Math.round((zoom / MAP_CELL_SIZE) * 100)}%
        </span>
        <Button
          type='button'
          size='icon'
          className='size-8'
          aria-label={t`Zoom in`}
          variant='ghost'
          disabled={zoom >= 80}
          onClick={() => setZoom(Math.min(80, zoom + 8))}>
          <Plus className='size-3.5' />
        </Button>
      </div>
    </div>
  );
}
function ModeButton({
  icon,
  label,
  shortcut,
  active,
  disabled,
  onClick,
  tooltip,
}: {
  icon: ReactNode;
  label: string;
  shortcut: string;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  tooltip: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className='inline-flex'>
          <Button
            type='button'
            aria-pressed={active}
            className={cn(
              'h-7 gap-1.5 px-2.5 text-xs has-[>svg]:px-2.5',
              active && 'bg-background shadow-xs'
            )}
            disabled={disabled}
            variant='ghost'
            onClick={onClick}>
            {icon}
            {label}
            <kbd className='rounded-xs border border-border bg-background/60 px-1 font-sans text-[10px] text-muted-foreground'>
              {shortcut}
            </kbd>
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}
