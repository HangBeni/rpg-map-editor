import { t } from '@lingui/core/macro';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link, useRouteContext } from '@tanstack/react-router';
import { useSubscription } from '@trpc/tanstack-react-query';
import { Link as LinkIcon, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { getActiveSession } from '@/server/active-session';
import { getNameInitial, getUserDisplayLabel } from '@/utils/name';
import { RefetchChannel } from '@/utils/refetch-channels';

import { SessionMembersDialog } from './session-members-dialog';
import { MapPreview } from './tables/map/preview';

function formatElapsed(ms: number) {
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  const minutes = Math.max(1, Math.round((ms % 3_600_000) / 60_000));
  if (days > 0) return t`${days}d ${hours}h`;
  if (hours > 0) return t`${hours}h`;
  return t`${minutes}m`;
}

export function SessionList() {
  const { auth, trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const {
    data: sessions,
    dataUpdatedAt: updatedAt,
    isPending,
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
  // Presence changes on any map publish to the session discovery channel;
  // refetching here keeps the connected-player counts live instead of only
  // updating on window focus.
  useSubscription(
    trpc.sync.listen.subscriptionOptions(
      {},
      {
        enabled: !!auth,
        onData: async (event) => {
          if (
            event.channel === null ||
            event.channel === RefetchChannel.sessionDiscovery
          )
            await refetch();
        },
      }
    )
  );
  const [now, setNow] = useState(Date.now);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [inviteTarget, setInviteTarget] = useState<{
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
  const handleCopyLink = useCallback(
    async (sessionId: string, guest: boolean) => {
      const url = `${window.location.origin}/session/${encodeURIComponent(sessionId)}${guest ? '?guest=1' : ''}`;
      try {
        await navigator.clipboard.writeText(url);
        setCopiedId(sessionId);
        toast.success(guest ? t`Guest link copied` : t`Invite link copied`);
        setTimeout(() => setCopiedId(null), 2000);
      } catch {
        toast.error(t`Could not copy invite link`);
      }
    },
    []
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

  const content = isPending ? null : isError ? (
    <div
      role='alert'
      className='flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-card p-4 text-sm'>
      <span>{t`Could not load sessions`}</span>
      <Button
        variant='outline'
        size='sm'
        onClick={async () => {
          await refetch();
        }}>
        {t`Retry`}
      </Button>
    </div>
  ) : !liveSessions?.length ? null : (
    <div className='grid gap-3'>
      {liveSessions.map((session) => {
        const elapsedMs = Math.max(0, now - session.createdAt.getTime());
        const presentMembers = session.members.filter((member) =>
          session.presentUserIds.includes(member.id)
        );
        const shownMembers = presentMembers.slice(0, 3);
        const extraMembers = presentMembers.length - shownMembers.length;
        const canManage = session.role === 'owner' || session.role === 'gm';
        return (
          <div
            key={session.id}
            className='flex flex-col gap-4 rounded-lg border border-border/60 bg-card p-4 sm:flex-row sm:items-center'>
            {session.currentMapId && (
              <div className='relative size-20 shrink-0 sm:size-24'>
                <MapPreview
                  map={{
                    id: session.currentMapId,
                    name: session.currentMapName ?? session.name,
                    updatedAt: session.lastActivityAt,
                  }}
                  width={120}
                  height={120}
                  className='mb-0'
                />
                {session.presenceCount > 0 && (
                  <span className='absolute top-1 left-1 flex items-center gap-1 rounded-full bg-background/80 px-1.5 py-0.5 text-[10px] font-medium'>
                    <span className='size-1.5 rounded-full bg-success' />
                    {session.presenceCount}
                  </span>
                )}
              </div>
            )}
            <div className='min-w-0 flex-1'>
              <div className='flex items-center gap-2'>
                <span className='relative flex size-2.5' aria-hidden='true'>
                  <span className='absolute inline-flex h-full w-full bg-success opacity-30' />
                  <span className='relative inline-flex size-2.5 rounded-full bg-success' />
                </span>
                <span className='text-xs font-medium text-success'>
                  {t`Live now`}
                </span>
                <span className='text-xs text-muted-foreground'>
                  · {formatElapsed(elapsedMs)}
                </span>
              </div>
              <h3 className='mt-1 truncate text-xl font-semibold tracking-tight'>
                {session.name}
              </h3>
              <p className='truncate text-sm text-muted-foreground'>
                {session.currentMapName
                  ? t`on ${session.currentMapName}`
                  : null}
                {session.currentMapName ? ' · ' : null}
                {t`${session.presenceCount} players connected`}
              </p>
            </div>
            <div className='flex shrink-0 flex-wrap items-center gap-2'>
              {shownMembers.length > 0 && (
                <div className='flex -space-x-2'>
                  {shownMembers.map((member) => (
                    <span
                      key={member.id}
                      className='flex size-7 items-center justify-center rounded-full border border-background bg-muted text-xs font-medium'>
                      {getNameInitial(getUserDisplayLabel(member))}
                    </span>
                  ))}
                  {extraMembers > 0 && (
                    <span className='flex size-7 items-center justify-center rounded-full border border-background bg-muted text-[10px]'>
                      +{extraMembers}
                    </span>
                  )}
                </div>
              )}
              {canManage && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type='button' variant='outline' size='sm'>
                      <LinkIcon className='size-4' />
                      {copiedId === session.id ? t`Copied` : t`Link`}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align='end'>
                    <DropdownMenuItem
                      onClick={() => handleCopyLink(session.id, false)}>
                      {t`Copy link`}
                    </DropdownMenuItem>
                    {session.allowGuests && (
                      <DropdownMenuItem
                        onClick={() => handleCopyLink(session.id, true)}>
                        {t`Copy guest link`}
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() =>
                        setInviteTarget({ id: session.id, name: session.name })
                      }>
                      {t`Manage members`}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              <Button asChild size='sm'>
                <Link
                  to='/session/$sessionId'
                  params={{ sessionId: session.id }}
                  search={{}}>
                  {activeSessionQuery.data === session.id
                    ? t`Resume`
                    : t`Rejoin`}
                </Link>
              </Button>
              {canManage && (
                <Button
                  type='button'
                  variant='ghost'
                  size='icon'
                  aria-label={t`Delete session`}
                  disabled={isDeleting || session.gmOrOwnerPresent}
                  onClick={async () => {
                    if (session.otherPresenceCount > 0)
                      setDeleteTarget({
                        id: session.id,
                        name: session.name,
                      });
                    else await confirmDelete(session);
                  }}>
                  <Trash2 className='size-4 text-destructive' />
                </Button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <>
      {content}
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
              onClick={async () => {
                if (deleteTarget) await confirmDelete(deleteTarget);
              }}>
              {t`Delete session`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <SessionMembersDialog
        open={!!inviteTarget}
        onOpenChange={(nextOpen) => !nextOpen && setInviteTarget(null)}
        sessionId={inviteTarget?.id ?? null}
      />
    </>
  );
}
