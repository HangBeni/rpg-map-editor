import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate, useRouteContext } from '@tanstack/react-router';
import { addDays, isAfter } from 'date-fns';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';

import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { buttonVariants } from '@/components/ui/button';
import { usePresence } from '@/hooks/use-presence-hook';
import { clearActiveSession } from '@/server/active-session';
import { cn } from '@/utils';

import { MapPresenceIndicator } from '../session/map-presence-indicator';

function isExpiringSoon(expiresAt: Date) {
  return isAfter(addDays(new Date(), 2), expiresAt);
}

export function EditorTopbar({
  mapName,
  newMap,
  mapId,
  expiresAt,
  sessionId,
}: {
  mapName: string | undefined;
  newMap: boolean;
  mapId: string | undefined;
  expiresAt?: Date;
  sessionId?: string;
}) {
  const { t, i18n } = useLingui();
  const { presence } = usePresence({ mapId });
  const navigate = useNavigate();
  const { queryClient } = useRouteContext({ from: '/_protected' });
  const leave = useMutation({
    mutationFn: (id: string) => clearActiveSession({ data: { sessionId: id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['active-session'] });
      await navigate({ to: '/dashboard' });
    },
    onError: (error) => toast.error(error.message),
  });

  return (
    <header
      data-token-drag-cancel-zone='true'
      className='pxl-panel absolute top-3 left-1/2 z-40 flex h-11 w-[calc(100%-7rem)] min-w-0 -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover px-1 text-foreground shadow-lg sm:w-auto sm:max-w-[calc(100%-9rem)] sm:gap-2 sm:px-3'>
      <Link
        to='/dashboard'
        onClick={(e) => {
          if (sessionId) {
            e.preventDefault();
            leave.mutate(sessionId);
          }
        }}
        aria-label={t`Go back`}
        className={cn(
          buttonVariants({ variant: 'ghost', size: 'icon' }),
          'bg-transparent'
        )}
        viewTransition>
        <ArrowLeft className='size-5' />
      </Link>
      <span className='min-w-0 flex-1 truncate text-sm font-medium'>
        {newMap ? t`New Map` : mapName}
      </span>
      <ThemeSwitcher />
      <LanguageSwitcher />
      <MapPresenceIndicator presentUserIds={presence} />
      {expiresAt && isExpiringSoon(expiresAt) && (
        <time
          dateTime={expiresAt.toISOString()}
          className='truncate text-xs text-muted-foreground'>
          {t`Expires ${expiresAt.toLocaleString(i18n.locale)}`}
        </time>
      )}
    </header>
  );
}
