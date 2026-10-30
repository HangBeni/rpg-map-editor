import { t } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useRouteContext } from '@tanstack/react-router';
import { addDays, isBefore } from 'date-fns';
import { RefreshCw, Trash2, Users } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Loader } from '@/components/ui/loader';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { getActiveSession } from '@/server/active-session';
import { cn } from '@/utils';

import { MapPreview } from './tables/map/preview';

const today = new Date();
export function SessionList() {
  const { i18n } = useLingui();
  const isMobile = useIsMobile();
  const { auth, trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const {
    data: sessions,
    dataUpdatedAt: updatedAt,
    isPending,
    isFetching,
    refetch,
    isError,
  } = useQuery(
    trpc.gameSession.list.queryOptions(undefined, {
      refetchOnWindowFocus: 'always',
      placeholderData: undefined,
    })
  );
  const activeSessionQuery = useQuery({
    queryKey: ['active-session', auth?.user.id],
    queryFn: () => getActiveSession(),
    refetchOnWindowFocus: 'always',
    placeholderData: undefined,
  });
  const [now, setNow] = useState(Date.now);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const { mutateAsync: deleteSession, isPending: isDeleting } = useMutation(
    trpc.gameSession.delete.mutationOptions()
  );
  const refreshSessions = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.gameSession.list.queryKey(),
      }),
      queryClient.invalidateQueries({ queryKey: ['active-session'] }),
    ]);
  }, [queryClient, trpc]);
  const confirmDelete = useCallback(
    async (session: { id: string; name: string }) => {
      try {
        await deleteSession({ sessionId: session.id });
        toast.success(t`Session deleted`);
        setDeleteTarget(null);
        await refreshSessions();
      } catch (error) {
        toast.error(t`Could not delete session`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
    [deleteSession, refreshSessions, setDeleteTarget]
  );
  useEffect(() => {
    if (!sessions?.length) return;
    // This timer only updates displayed countdowns; it does not poll the server.
    const interval = setInterval(() => setNow(Date.now()), 60_000);
    const remaining =
      Math.min(...sessions.map((session) => session.expiresInMs)) -
      Math.max(0, Date.now() - updatedAt);
    const expiry = setTimeout(
      async () => {
        setNow(Date.now());
        await refreshSessions();
      },
      Math.max(1000, remaining)
    );
    return () => {
      clearInterval(interval);
      clearTimeout(expiry);
    };
  }, [sessions, updatedAt, refreshSessions]);

  const elapsed = Math.max(0, now - updatedAt);
  const liveSessions = sessions?.filter(
    (session) => session.expiresInMs > elapsed
  );

  const content = (
    <>
      <Card className='min-w-0 lg:sticky lg:top-16'>
        <CardHeader>
          <div className='flex items-center gap-2'>
            <span className='relative flex size-2.5' aria-hidden='true'>
              <span className='absolute inline-flex h-full w-full bg-success opacity-30' />
              <span className='relative inline-flex size-2.5 bg-success' />
            </span>
            <CardTitle className='text-base'>{t`Active sessions`}</CardTitle>
          </div>
          <CardAction>
            <Button
              type='button'
              variant='ghost'
              size='icon'
              onClick={() => void refreshSessions()}
              disabled={isFetching}
              aria-label={t`Refresh active sessions`}>
              <RefreshCw
                className={cn('size-4', isFetching && 'animate-spin')}
              />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className='grid gap-3'>
          {isPending ? (
            <Loader />
          ) : isError ? (
            <div role='alert' className='grid gap-2'>
              <p>{t`Could not load sessions`}</p>
              <Button variant='outline' onClick={() => void refetch()}>
                {t`Retry`}
              </Button>
            </div>
          ) : !liveSessions?.length ? (
            <p className='text-sm text-muted-foreground'>
              {t`No active sessions`}
            </p>
          ) : (
            liveSessions.map((session, index) => {
              const remaining = Math.max(0, session.expiresInMs - elapsed);
              const days = Math.floor(remaining / 86_400_000);
              const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
              const minutes = Math.ceil((remaining % 3_600_000) / 60_000);
              const countdown =
                days > 0
                  ? t`${days}d ${hours}h`
                  : hours > 0
                    ? t`${hours}h`
                    : t`${minutes}m`;
              const present = session.presenceCount;
              return (
                <Fragment key={session.id}>
                  <div className='relative grid grid-cols-2 items-center gap-2'>
                    {session.currentMapId && (
                      <div className='relative hidden size-24 shrink-0 sm:block'>
                        <MapPreview
                          map={{
                            id: session.currentMapId,
                            name: session.currentMapName ?? session.name,
                            updatedAt: session.lastActivityAt,
                          }}
                        />
                        {present > 0 && (
                          <span className='absolute top-0 left-0 ml-2 flex items-center gap-1'>
                            <span className='size-1.5 rounded-full bg-success' />
                            {present}
                          </span>
                        )}
                      </div>
                    )}
                    <div className='grid gap-2'>
                      <p className='truncate text-sm font-medium'>
                        {session.name}
                      </p>
                      <p className='truncate text-xs text-muted-foreground'>
                        {session.currentMapName}
                      </p>
                      <p className='text-xs text-muted-foreground'>
                        {isBefore(session.expiresAt, addDays(today, 1)) && (
                          <time
                            dateTime={session.expiresAt.toISOString()}
                            title={session.expiresAt.toLocaleString(
                              i18n.locale
                            )}>
                            {t`Expires in ${countdown}`}
                          </time>
                        )}
                      </p>
                      {(session.role === 'owner' || session.role === 'gm') && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='icon'
                          className='absolute top-0 right-0'
                          aria-label={t`Delete session`}
                          disabled={isDeleting || session.gmOrOwnerPresent}
                          onClick={async () =>
                            session.otherPresenceCount > 0
                              ? setDeleteTarget({
                                  id: session.id,
                                  name: session.name,
                                })
                              : await confirmDelete(session)
                          }>
                          <Trash2 className='size-4 text-destructive' />
                        </Button>
                      )}
                      <Button asChild size='sm' variant='outline'>
                        <Link
                          to='/session/$sessionId'
                          params={{ sessionId: session.id }}
                          search={{}}>
                          {activeSessionQuery.data === session.id
                            ? t`Resume`
                            : t`Join`}
                        </Link>
                      </Button>
                    </div>
                  </div>
                  {index + 1 !== liveSessions.length && <Separator />}
                </Fragment>
              );
            })
          )}
        </CardContent>
      </Card>
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(nextOpen) => !nextOpen && setDeleteTarget(null)}>
        <DialogContent className='sm:max-w-106.25'>
          <DialogHeader>
            <DialogTitle>{t`Delete session`}</DialogTitle>
            <DialogDescription>
              {deleteTarget &&
                t`Deleting ${deleteTarget.name} will disconnect the other players in it. This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className='gap-2'>
            <Button
              type='button'
              variant='secondary'
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}>
              {t`Cancel`}
            </Button>
            <Button
              type='button'
              variant='destructive'
              disabled={isDeleting}
              onClick={() => deleteTarget && void confirmDelete(deleteTarget)}>
              {t`Delete session`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  if (!isMobile) return content;

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button className='fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 h-11 max-w-[calc(100%-2rem)]'>
          <Users className='size-4' />
          {t`Active sessions`}
          {!!liveSessions?.length && <span>({liveSessions.length})</span>}
        </Button>
      </SheetTrigger>
      <SheetContent
        aria-describedby={undefined}
        className='w-[calc(100%-1rem)] overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-md'>
        <SheetHeader className='px-0 pr-10'>
          <SheetTitle>{t`Active sessions`}</SheetTitle>
        </SheetHeader>
        {content}
      </SheetContent>
    </Sheet>
  );
}
