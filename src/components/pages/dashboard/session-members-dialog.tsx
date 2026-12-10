import { t } from '@lingui/core/macro';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { MultiSelect } from '@/components/multi-select';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/utils';
import { getUserDisplayLabel } from '@/utils/name';

const INVITE_ROLES = ['viewer', 'player'] as const;
type InviteRole = (typeof INVITE_ROLES)[number];

export function SessionMembersDialog({
  open,
  onOpenChange,
  sessionId,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string | null;
  onDone?: () => void;
}) {
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [searchText, setSearchText] = useState<string | undefined>(undefined);
  const [role, setRole] = useState<InviteRole>('player');
  const [userIds, setUserIds] = useState<string[]>([]);
  const debouncedSearch = useDebounce(searchText, 300);

  const { data: session } = useQuery(
    trpc.gameSession.get.queryOptions(
      { sessionId: sessionId ?? '' },
      {
        enabled: open && !!sessionId,
      }
    )
  );
  const { data: users } = useQuery(
    trpc.user.search.queryOptions(
      { search: debouncedSearch },
      {
        enabled: open,
        placeholderData: keepPreviousData,
      }
    )
  );
  const { mutateAsync: invite, isPending: inviting } = useMutation(
    trpc.gameSession.invite.mutationOptions()
  );
  const { mutateAsync: revoke, isPending: revoking } = useMutation(
    trpc.gameSession.revoke.mutationOptions()
  );
  const busy = inviting || revoking;

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(
        trpc.gameSession.get.queryOptions({ sessionId: sessionId ?? '' })
      ),
      queryClient.invalidateQueries(trpc.gameSession.list.queryOptions()),
    ]);

  const excludedIds = new Set(
    (session?.members ?? []).map((member) => member.id)
  );
  const userOptions = (users ?? [])
    .filter((user) => !excludedIds.has(user.id))
    .map((user) => ({
      label: getUserDisplayLabel(user),
      value: user.id,
    }));

  const handleInvite = async () => {
    if (!sessionId || !userIds.length) return;
    try {
      await invite({ sessionId, role, userIds });
      setUserIds([]);
      setSearchText(undefined);
      await refresh();
    } catch (error) {
      toast.error(t`Could not invite users`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    }
  };

  const handleRevoke = async (userId: string) => {
    if (!sessionId) return;
    try {
      await revoke({ sessionId, userId });
      await refresh();
    } catch (error) {
      toast.error(t`Could not remove user`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Session members`}</DialogTitle>
          <DialogDescription>
            {t`Users shared on the source map were invited. Add or remove users before starting.`}
          </DialogDescription>
        </DialogHeader>
        <div className='grid gap-3'>
          <MultiSelect
            className='border-input bg-background text-foreground'
            enableSearch
            onSearchChange={setSearchText}
            onValueChange={setUserIds}
            options={userOptions}
            placeholder={t`Search users...`}
            value={userIds}
            disabled={busy}
            type='button'
          />
          <div className='flex items-center gap-2'>
            <span className='text-xs font-medium text-muted-foreground'>
              {t`Role`}
            </span>
            <div className='flex flex-1 rounded-md border border-input p-0.5'>
              {INVITE_ROLES.map((inviteRole) => (
                <button
                  aria-pressed={role === inviteRole}
                  className={cn(
                    'flex-1 rounded px-2 py-1 text-xs transition-colors',
                    role === inviteRole
                      ? 'bg-accent text-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                  key={inviteRole}
                  onClick={() => setRole(inviteRole)}
                  disabled={busy}
                  type='button'>
                  {inviteRole === 'player' ? t`Player` : t`Viewer`}
                </button>
              ))}
            </div>
            <Button
              size='sm'
              variant='outline'
              disabled={busy || !userIds.length}
              onClick={async () => {
                await handleInvite();
              }}>
              <UserPlus className='size-4' />
              {t`Invite`}
            </Button>
          </div>
          <ul className='max-h-56 space-y-2 overflow-y-auto'>
            {session?.members.map((member) => (
              <li
                key={member.id}
                className='flex items-center justify-between gap-2 text-sm'>
                <span className='min-w-0 wrap-break-word'>
                  {getUserDisplayLabel(member)}
                  {member.isAnonymous && ` (${t`Guest`})`}
                </span>
                {member.role === 'owner' || member.role === 'gm' ? (
                  <span className='text-xs text-muted-foreground'>
                    {member.role === 'owner' ? t`Owner` : t`GM`}
                  </span>
                ) : (
                  <div className='flex shrink-0 items-center gap-1'>
                    <span className='text-xs text-muted-foreground'>
                      {member.role === 'player' ? t`Player` : t`Viewer`}
                    </span>
                    <Button
                      type='button'
                      size='sm'
                      variant='ghost'
                      aria-label={t`Remove ${getUserDisplayLabel(member)}`}
                      disabled={busy}
                      onClick={async () => {
                        await handleRevoke(member.id);
                      }}>
                      <X className='size-4' />
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
        <DialogFooter className='gap-2'>
          <Button
            type='button'
            variant='secondary'
            disabled={busy}
            onClick={() => onOpenChange(false)}>
            {t`Cancel`}
          </Button>
          {onDone && (
            <Button type='button' disabled={busy} onClick={onDone}>
              {t`Start session`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
