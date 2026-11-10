import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { Link, useNavigate, useRouteContext } from '@tanstack/react-router';
import { addDays, isAfter } from 'date-fns';
import { ArrowLeft, ArrowUpCircle } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { LanguageSwitcher } from '@/components/language-switcher';
import SignOutButton from '@/components/sign-out-button';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { buttonVariants } from '@/components/ui/button';
import { usePresence } from '@/hooks/use-presence-hook';
import { useIsMobile } from '@/hooks/use-mobile';
import { clearActiveSession } from '@/server/active-session';
import { cn } from '@/utils';

import { MapPresenceIndicator } from '../session/map-presence-indicator';

function isExpiringSoon(expiresAt: Date) {
  return isAfter(addDays(new Date(), 2), expiresAt);
}

function EditableMapName({
  value,
  onRename,
}: {
  value: string;
  onRename: (name: string) => Promise<void>;
}) {
  const { t } = useLingui();
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [pending, setPending] = useState(false);

  const commit = async () => {
    if (saving.current) return;
    const trimmed = (inputRef.current?.value ?? '').trim();
    if (!trimmed || trimmed === value) {
      setEditing(false);
      return;
    }
    saving.current = true;
    setPending(true);
    try {
      await onRename(trimmed);
      setEditing(false);
    } catch {
      // Keep the input mounted so the draft can be retried.
    } finally {
      saving.current = false;
      setPending(false);
    }
  };

  if (!editing) {
    return (
      <button
        type='button'
        onClick={() => setEditing(true)}
        aria-label={t`Rename map`}
        className='min-w-0 flex-1 cursor-text truncate rounded-sm border-b border-transparent px-0.5 text-left text-sm font-medium transition-colors hover:border-border'>
        {value}
      </button>
    );
  }

  return (
    <input
      ref={inputRef}
      autoFocus
      defaultValue={value}
      onBlur={() => void commit()}
      disabled={pending}
      maxLength={200}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
        else if (e.key === 'Escape') setEditing(false);
      }}
      aria-label={t`Map name`}
      className='min-w-0 flex-1 truncate border-0 border-b border-border bg-transparent px-0.5 text-sm font-medium outline-none'
    />
  );
}

export function EditorTopbar({
  mapName,
  newMap,
  mapId,
  expiresAt,
  sessionId,
  canWrite,
}: {
  mapName: string | undefined;
  newMap: boolean;
  mapId: string | undefined;
  expiresAt?: Date;
  sessionId?: string;
  canWrite: boolean;
}) {
  const { t, i18n } = useLingui();
  const { presence } = usePresence({ mapId });
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { auth, queryClient, trpc } = useRouteContext({ from: '/_protected' });
  const leave = useMutation({
    mutationFn: (id: string) => clearActiveSession({ data: { sessionId: id } }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['active-session'] });
      await navigate({ to: '/dashboard' });
    },
    onError: (error) => toast.error(error.message),
  });

  const rename = useMutation(
    trpc.map.rename.mutationOptions({
      onSuccess: async () => {
        if (mapId) {
          await queryClient.invalidateQueries(
            trpc.map.getMapById.queryOptions({
              id: mapId,
              includeChunks: false,
            })
          );
        }
      },
      onError: (error) => toast.error(error.message),
    })
  );

  const canRename = !newMap && !sessionId && canWrite && !!mapId && !!mapName;

  return (
    <header
      data-token-drag-cancel-zone='true'
      className='pxl-panel absolute top-3 left-1/2 z-40 flex h-11 w-[calc(100%-7rem)] min-w-0 -translate-x-1/2 items-center gap-1 rounded-xl border border-border bg-popover px-1 text-foreground shadow-lg sm:w-auto sm:max-w-[calc(100%-9rem)] sm:gap-2 sm:px-3'>
      {auth?.user.isAnonymous ? (
        <>
          <Link
            to='/sign-up'
            aria-label={t`Upgrade to a full account`}
            className={cn(
              buttonVariants({
                variant: 'ghost',
                size: isMobile ? 'icon' : 'default',
              }),
              'bg-transparent'
            )}>
            <ArrowUpCircle className='size-5' />
            <span className={cn(isMobile && 'hidden')}>{t`Upgrade`}</span>
          </Link>
          <SignOutButton />
        </>
      ) : (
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
          )}>
          <ArrowLeft className='size-5' />
        </Link>
      )}
      {canRename ? (
        <EditableMapName
          value={mapName}
          onRename={async (name) => {
            await rename.mutateAsync({ mapId: mapId!, name });
          }}
        />
      ) : (
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {newMap ? t`New Map` : mapName}
        </span>
      )}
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
