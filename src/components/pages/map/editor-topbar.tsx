import { useLingui } from '@lingui/react/macro';
import { Link, useRouteContext } from '@tanstack/react-router';
import { ArrowLeft, Brush, Library } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { usePresence } from '@/hooks/use-presence-hook';
import { cn } from '@/utils';

import { MapPresenceIndicator } from './map-presence-indicator';

export function EditorTopbar({
  mapName,
  newMap,
  mapId,
}: {
  mapName: string | undefined;
  newMap: boolean;
  mapId: string | undefined;
}) {
  const { auth } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const { t } = useLingui();

  const { presence } = usePresence({
    mapId,
    userId: auth.user.id,
  });

  return (
    <header className='flex h-12 shrink-0 items-center justify-between border-b border-zinc-800 bg-[#111418] px-2'>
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
          {t`Builder`}
          <span className='size-4 rounded-full bg-zinc-950' />
        </div>
      </div>

      <div className='flex items-center gap-2 text-sm font-semibold'>
        <Library className='size-4 text-emerald-400' />
        <span>{newMap ? t`New Map` : mapName}</span>
        <MapPresenceIndicator presentUserIds={presence} />
      </div>

      <div className='hidden items-center gap-2 text-sm font-bold sm:flex'>
        <div className='flex size-7 items-center justify-center rounded-md bg-emerald-500 text-emerald-950'>
          <Library className='size-4' />
        </div>
        <span>RealmForge</span>
      </div>
    </header>
  );
}
