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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { IconButton } from '@/components/ui/icon-button';

export function EditorFooter({
  onResetZoom,
  onToggleGrid,
  onZoomIn,
  onZoomOut,
  showGrid,
  zoom,
}: {
  onResetZoom?: () => void;
  onToggleGrid?: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  showGrid?: boolean;
  zoom?: number;
}) {
  const zoomPercent = Math.round((zoom ?? 1) * 100);
  return (
    <footer className='shrink-0 border-t border-zinc-800 bg-[#111418] px-2 py-2 md:h-12 md:px-3 md:py-0'>
      <div className='flex min-w-0 items-center md:grid md:h-full md:grid-cols-[auto_minmax(0,1fr)_auto] md:gap-3'>
        <div className='hidden items-center gap-2 md:flex'>
          <IconButton disabled label={t`Undo`}>
            <Undo2 />
          </IconButton>
          <IconButton disabled label={t`Redo`}>
            <Undo2 className='scale-x-[-1]' />
          </IconButton>
        </div>

        <div className='-mx-2 flex min-w-0 flex-1 items-center justify-center gap-2 overflow-x-auto px-2 md:mx-0 md:gap-6 md:overflow-visible md:p-0'>
          <div className='flex shrink-0 items-center gap-1 md:hidden'>
            <IconButton disabled label={t`Undo`}>
              <Undo2 />
            </IconButton>
            <IconButton disabled label={t`Redo`}>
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
              <DropdownMenuItem className='bg-emerald-600/15 text-emerald-300 focus:bg-emerald-600/20 focus:text-emerald-200'>
                <Paintbrush className='size-4' />
                {t`Paint`}
              </DropdownMenuItem>
              <DropdownMenuItem className='focus:bg-zinc-800 focus:text-zinc-100'>
                <Eraser className='size-4' />
                {t`Erase`}
              </DropdownMenuItem>
              <DropdownMenuItem className='focus:bg-zinc-800 focus:text-zinc-100'>
                <MousePointer2 className='size-4' />
                {t`Select`}
              </DropdownMenuItem>
              <DropdownMenuItem className='focus:bg-zinc-800 focus:text-zinc-100'>
                <Hand className='size-4' />
                {t`Pan`}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <div className='hidden shrink-0 items-center gap-1 rounded-md md:flex'>
            <IconButton active label={t`Paint`}>
              <Paintbrush />
            </IconButton>
            <IconButton label={t`Erase`}>
              <Eraser />
            </IconButton>
            <IconButton label={t`Select`}>
              <MousePointer2 />
            </IconButton>
            <IconButton label={t`Pan`}>
              <Hand />
            </IconButton>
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
