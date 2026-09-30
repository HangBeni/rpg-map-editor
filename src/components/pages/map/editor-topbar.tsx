import { useLingui } from '@lingui/react/macro';
import { Link } from '@tanstack/react-router';
import { addDays, isAfter } from 'date-fns';
import { ArrowLeft } from 'lucide-react';

import { usePresence } from '@/hooks/use-presence-hook';

import { MapPresenceIndicator } from './map-presence-indicator';

export function EditorTopbar({
  mapName,
  newMap,
  mapId,
  expiresAt,
}: {
  mapName: string | undefined;
  newMap: boolean;
  mapId: string | undefined;
  expiresAt?: Date;
}) {
  const { t, i18n } = useLingui();
  const { presence } = usePresence({ mapId });
  return (
    <header
      data-token-drag-cancel-zone='true'
      className='absolute top-3 left-1/2 z-40 flex h-11 max-w-[calc(100%-9rem)] -translate-x-1/2 items-center gap-2 rounded-xl border border-slate-600/70 bg-slate-950/95 pr-3 text-slate-100 shadow-lg'>
      <Link
        to='/dashboard'
        aria-label={t`Go back`}
        className='flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400'>
        <ArrowLeft className='size-5' />
      </Link>
      <span className='truncate text-sm font-medium'>
        {newMap ? t`New Map` : mapName}
      </span>
      <MapPresenceIndicator presentUserIds={presence} />
      {expiresAt && isAfter(addDays(new Date(), 2), expiresAt) ? (
        <time
          dateTime={expiresAt.toISOString()}
          className='truncate text-xs text-slate-400'>
          {t`Expires ${expiresAt.toLocaleString(i18n.locale)}`}
        </time>
      ) : null}
    </header>
  );
}
