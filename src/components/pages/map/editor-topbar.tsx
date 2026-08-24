import { Trans, useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { ArrowLeft, Brush, Library } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/utils';

import { MapPresenceIndicator } from './map-presence-indicator';

export function EditorTopbar({
  mapName,
  newMap,
  presence,
}: {
  mapName: string | undefined;
  newMap: boolean;
  presence: React.ComponentProps<typeof MapPresenceIndicator> | undefined;
}) {
  const { t } = useLingui();

  return (
    <header className='flex h-12 shrink-0 items-center justify-between border-zinc-800 border-b bg-[#111418] px-2'>
      <div className='flex items-center gap-2'>
        <Link
          to='/dashboard'
          className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }))}>
          <IconButton label={t`Go back`} variant='ghost'>
            <ArrowLeft />
          </IconButton>
        </Link>
        <div className='flex h-8 items-center gap-3 rounded-md border border-zinc-700 bg-zinc-800/60 px-3 text-sm text-zinc-300'>
          <Brush className='size-4 text-emerald-400' />
          <Trans>Builder</Trans>
          <span className='size-4 rounded-full bg-zinc-950' />
        </div>
      </div>

      <div className='flex items-center gap-2 font-semibold text-sm'>
        <Library className='size-4 text-emerald-400' />
        <span>{newMap ? <Trans>New Map</Trans> : mapName}</span>
        {presence ? <MapPresenceIndicator {...presence} /> : null}
      </div>

      <div className='hidden items-center gap-2 font-bold text-sm sm:flex'>
        <div className='flex size-7 items-center justify-center rounded-md bg-emerald-500 text-emerald-950'>
          <Library className='size-4' />
        </div>
        <span>RealmForge</span>
      </div>
    </header>
  );
}
