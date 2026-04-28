import { Trans, useLingui } from '@lingui/react/macro';
import { ArrowLeft, Brush, Library } from 'lucide-react';

import { IconButton } from './icon-button';

export function EditorTopbar({
  mapName,
  newMap,
}: {
  mapName: string | undefined;
  newMap: boolean;
}) {
  const { t } = useLingui();

  return (
    <header className='flex h-12 shrink-0 items-center justify-between border-zinc-800 border-b bg-[#111418] px-2'>
      <div className='flex items-center gap-2'>
        <IconButton label={t`Go back`} variant='ghost'>
          <ArrowLeft />
        </IconButton>
        <div className='flex h-8 items-center gap-3 rounded-md border border-zinc-700 bg-zinc-800/60 px-3 text-sm text-zinc-300'>
          <Brush className='size-4 text-emerald-400' />
          <Trans>Builder</Trans>
          <span className='size-4 rounded-full bg-zinc-950' />
        </div>
      </div>

      <div className='absolute left-1/2 flex -translate-x-1/2 items-center gap-2 font-semibold text-sm'>
        <Library className='size-4 text-emerald-400' />
        <span>{newMap ? <Trans>New Map</Trans> : mapName}</span>
      </div>

      <div className='flex items-center gap-2 font-bold text-sm'>
        <div className='flex size-7 items-center justify-center rounded-md bg-emerald-500 text-emerald-950'>
          <Library className='size-4' />
        </div>
        <span>RealmForge</span>
      </div>
    </header>
  );
}
