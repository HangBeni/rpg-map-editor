import { useLingui } from '@lingui/react/macro';
import { useState } from 'react';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { iconPresets } from '@/utils/token-template';

export function PortraitDialog({
  open,
  onOpenChange,
  assetPreview,
  iconPreset,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assetPreview: string | null;
  iconPreset: string;
}) {
  const { t } = useLingui();
  const [zoom, setZoom] = useState(118);
  const presetValue =
    iconPresets.find((preset) => preset.id === iconPreset)?.value ?? '?';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Token portrait`}</DialogTitle>
          <DialogDescription>
            {t`Zoom in to inspect the portrait before it is used on the grid.`}
          </DialogDescription>
        </DialogHeader>
        <div className='grid gap-6 @sm:grid-cols-[auto_minmax(0,1fr)]'>
          <div className='grid justify-items-center gap-4'>
            <div className='relative size-52 overflow-hidden rounded-full border-[3px] border-double border-folio-rule bg-folio-soft'>
              {assetPreview ? (
                <img
                  alt=''
                  className='size-full object-cover'
                  src={assetPreview}
                  style={{ transform: `scale(${zoom / 100})` }}
                />
              ) : (
                <div className='grid size-full place-items-center text-6xl'>
                  {presetValue}
                </div>
              )}
            </div>
            <label className='flex w-52 items-center gap-3 text-xs text-muted-foreground'>
              {t`Zoom`}
              <input
                aria-label={t`Portrait zoom`}
                className='flex-1 accent-primary'
                max={200}
                min={100}
                onChange={(event) => setZoom(+event.target.value)}
                type='range'
                value={zoom}
              />
            </label>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
