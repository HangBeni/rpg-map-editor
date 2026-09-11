import { t } from '@lingui/core/macro';
import {
  Eraser,
  Grid3X3,
  Hand,
  MousePointer2,
  Paintbrush,
  RotateCcw,
  Save,
  Share2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { cn } from '@/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconButton } from '@/components/ui/icon-button';
import type { EditorTool } from '@/utils/editor-types';

const TOOLS: { icon: typeof Paintbrush; label: string; tool: EditorTool }[] = [
  { icon: Paintbrush, label: 'Paint', tool: 'paint' },
  { icon: Eraser, label: 'Erase', tool: 'erase' },
  { icon: MousePointer2, label: 'Select', tool: 'select' },
  { icon: Hand, label: 'Pan', tool: 'pan' },
];

export function EditorFooter({
  canRedo,
  canUndo,
  onRedo,
  onResetZoom,
  onToggleGrid,
  onToolChange,
  onUndo,
  onZoomIn,
  onZoomOut,
  showGrid,
  tool,
  zoom,
}: {
  canRedo?: boolean;
  canUndo?: boolean;
  onRedo?: () => void;
  onResetZoom?: () => void;
  onToggleGrid?: () => void;
  onToolChange?: (tool: EditorTool) => void;
  onUndo?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  showGrid?: boolean;
  tool?: EditorTool;
  zoom?: number;
}) {
  const zoomPercent = Math.round((zoom ?? 1) * 100);
  return (
    <footer className='shrink-0 border-t border-zinc-800 bg-[#111418] px-2 py-2 md:h-12 md:px-3 md:py-0'>
      <div className='flex min-w-0 items-center md:grid md:h-full md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-3'>
        <div className='hidden items-center gap-2 md:flex'>
          <IconButton disabled={!canUndo} label={t`Undo`} onClick={onUndo}>
            <Undo2 />
          </IconButton>
          <IconButton disabled={!canRedo} label={t`Redo`} onClick={onRedo}>
            <Undo2 className='scale-x-[-1]' />
          </IconButton>
        </div>

        <div className='-mx-2 flex min-w-0 flex-1 items-center justify-center gap-2 overflow-x-auto px-2 md:mx-0 md:gap-6 md:overflow-visible md:p-0'>
          <div className='flex shrink-0 items-center gap-1 md:hidden'>
            <IconButton disabled={!canUndo} label={t`Undo`} onClick={onUndo}>
              <Undo2 />
            </IconButton>
            <IconButton disabled={!canRedo} label={t`Redo`} onClick={onRedo}>
              <Undo2 className='scale-x-[-1]' />
            </IconButton>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                aria-label={t`Select tool`}
                className='size-8 shrink-0 border-0 bg-inherit p-0 text-zinc-400 shadow-none hover:bg-zinc-800 hover:text-zinc-100 md:hidden'
                size='icon'
                variant='ghost'>
                <Paintbrush className='size-4 text-emerald-400' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align='start'
              className='border-zinc-800 bg-[#111418] text-zinc-200'>
              {TOOLS.map(({ icon: Icon, label, tool: toolValue }) => (
                <DropdownMenuItem
                  className={cn(
                    'focus:bg-zinc-800 focus:text-zinc-100',
                    tool === toolValue &&
                      'bg-emerald-600/15 text-emerald-300 focus:bg-emerald-600/20 focus:text-emerald-200'
                  )}
                  key={toolValue}
                  onClick={() => onToolChange?.(toolValue)}>
                  <Icon className='size-4' />
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <div className='hidden shrink-0 items-center gap-1 rounded-md md:flex'>
            {TOOLS.map(({ icon: Icon, label, tool: toolValue }) => (
              <IconButton
                active={tool === toolValue}
                disabled={!onToolChange}
                key={toolValue}
                label={label}
                onClick={() => onToolChange?.(toolValue)}>
                <Icon />
              </IconButton>
            ))}
          </div>

          <div className='flex shrink-0 items-center gap-1 rounded-md text-sm text-zinc-400'>
            <IconButton
              disabled={!onZoomOut}
              label={t`Zoom out`}
              onClick={onZoomOut}>
              <ZoomOut />
            </IconButton>
            <span className='hidden min-w-10 text-center tabular-nums sm:flex'>
              {zoomPercent}%
            </span>
            <IconButton
              disabled={!onZoomIn}
              label={t`Zoom in`}
              onClick={onZoomIn}>
              <ZoomIn />
            </IconButton>
            <IconButton
              disabled={!onResetZoom || zoomPercent === 100}
              label={t`Reset zoom`}
              onClick={onResetZoom}>
              <RotateCcw />
            </IconButton>
            <IconButton
              active={showGrid}
              disabled={!onToggleGrid}
              label={t`Toggle grid`}
              onClick={onToggleGrid}>
              <Grid3X3 />
            </IconButton>
          </div>

          <div className='flex shrink-0 items-center gap-2'>
            <Button
              className='h-8 bg-emerald-600 px-2 text-emerald-950 hover:bg-emerald-500 sm:px-3'
              disabled
              size='sm'>
              <Save className='size-4' />
              <span className='hidden sm:inline'>{t`Save`}</span>
            </Button>
            <Button
              className='h-8 border-zinc-700 bg-transparent px-2 text-zinc-200 hover:bg-zinc-800 sm:px-3'
              disabled
              size='sm'
              variant='outline'>
              <Share2 className='size-4' />
              <span className='hidden sm:inline'>{t`Share`}</span>
            </Button>
          </div>
        </div>
      </div>
    </footer>
  );
}
