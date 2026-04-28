import { Trans, useLingui } from '@lingui/react/macro';
import {
  Eraser,
  Grid3X3,
  Hand,
  MousePointer2,
  Paintbrush,
  Save,
  Share2,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

import { Button } from '@/components/ui/button';

import { IconButton } from './icon-button';

export function EditorFooter() {
  const { t } = useLingui();

  return (
    <footer className='flex h-12 shrink-0 items-center justify-between border-zinc-800 border-t bg-[#111418] px-3'>
      <div className='flex items-center gap-2'>
        <IconButton disabled label={t`Undo`}>
          <Undo2 />
        </IconButton>
        <IconButton disabled label={t`Redo`}>
          <Undo2 className='scale-x-[-1]' />
        </IconButton>
      </div>

      <div className='absolute left-1/2 flex -translate-x-1/2 items-center gap-6'>
        <div className='flex items-center gap-1 rounded-md bg-zinc-800 p-1'>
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

        <div className='flex items-center gap-3 text-sm text-zinc-400'>
          <IconButton label={t`Zoom out`}>
            <ZoomOut />
          </IconButton>
          <span>100%</span>
          <IconButton label={t`Zoom in`}>
            <ZoomIn />
          </IconButton>
          <IconButton active label={t`Toggle grid`}>
            <Grid3X3 />
          </IconButton>
        </div>

        <div className='flex items-center gap-2'>
          <Button
            className='h-8 bg-emerald-600 text-emerald-950 hover:bg-emerald-500'
            disabled
            size='sm'>
            <Save className='size-4' />
            <Trans>Save</Trans>
          </Button>
          <Button
            className='h-8 border-zinc-700 bg-transparent text-zinc-200 hover:bg-zinc-800'
            disabled
            size='sm'
            variant='outline'>
            <Share2 className='size-4' />
            <Trans>Share</Trans>
          </Button>
          <IconButton disabled label={t`Delete map`}>
            <Trash2 />
          </IconButton>
        </div>
      </div>

      <p className='text-xs text-zinc-500'>
        <Trans>Builder Mode</Trans>
      </p>
    </footer>
  );
}
