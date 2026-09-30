import { useLingui } from '@lingui/react/macro';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { MultiSelect } from '@/components/multi-select';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useDebounce } from '@/hooks/use-debounce';
import { cn } from '@/utils';

const SHARE_ROLES = ['viewer', 'player', 'gm'] as const;
type ShareRole = (typeof SHARE_ROLES)[number];

export function SharePopover({
  mapId,
  sessionId,
}: {
  mapId: string;
  sessionId?: string;
}) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected',
  });
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<ShareRole>('viewer');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [searchText, setSearchText] = useState<string | undefined>(undefined);

  const debouncedSearch = useDebounce(searchText, 300);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchText(undefined);
      setSelectedUserIds([]);
    }
  };

  const { data: users } = useQuery({
    ...trpc.user.search.queryOptions({ search: debouncedSearch }),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const { mutateAsync: share, isPending: sharing } = useMutation(
    trpc.map.share.mutationOptions()
  );

  const { mutateAsync: invite, isPending: inviting } = useMutation(
    trpc.gameSession.invite.mutationOptions()
  );
  const { mutateAsync: changeMemberRole, isPending: changingRole } =
    useMutation(trpc.gameSession.setRole.mutationOptions());
  const { data: session } = useQuery({
    ...trpc.gameSession.get.queryOptions({ sessionId: sessionId ?? '' }),
    enabled: open && !!sessionId,
  });
  const busy = sharing || inviting || changingRole;
  const roles = sessionId
    ? SHARE_ROLES.filter((role) => role !== 'gm')
    : SHARE_ROLES;
  const roleLabels = {
    gm: t`GM`,
    player: t`Player`,
    viewer: t`Viewer`,
  };

  const userOptions = (users ?? [])
    .filter((user) => !session?.members.some((member) => member.id === user.id))
    .map((user) => ({
      label: user.name,
      value: user.id,
    }));

  const handleConfirm = async () => {
    if (selectedUserIds.length === 0) return;

    try {
      const result = sessionId
        ? await invite({
            sessionId,
            role: role === 'gm' ? 'viewer' : role,
            userIds: selectedUserIds,
          })
        : await share({ mapId, role, userIds: selectedUserIds });
      if (sessionId)
        await queryClient.invalidateQueries(
          trpc.gameSession.get.queryOptions({ sessionId })
        );
      await queryClient.invalidateQueries(
        trpc.map.sharedWith.queryOptions(mapId)
      );
      const count = result.sharedCount;
      toast.success(t`Shared with ${count} users`);
      handleOpenChange(false);
    } catch (error) {
      toast.error(t`Could not share map`, {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          aria-label={sessionId ? t`Invite to session` : t`Share map`}
          size={sessionId ? 'icon' : 'default'}
          variant='ghost'>
          <Share2 className='size-4' />
          <span className='hidden sm:inline'>{sessionId ? `` : t`Share`}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        className='w-72 border-zinc-800 bg-[#111418] p-3 text-zinc-200'>
        <div className='space-y-3'>
          <div>
            <div className='text-sm font-semibold'>
              {sessionId ? t`Session members` : t`Share map`}
            </div>
            <p className='text-xs text-zinc-400'>
              {sessionId
                ? t`Invite users to every map in this session.`
                : t`Select users to share this map with.`}
            </p>
          </div>
          <MultiSelect
            className='border-zinc-700 bg-zinc-900 text-zinc-200'
            enableSearch
            onSearchChange={setSearchText}
            onValueChange={setSelectedUserIds}
            options={userOptions}
            placeholder={t`Search users...`}
            value={selectedUserIds}
          />
          <div className='flex items-center gap-2'>
            <span className='text-xs font-medium text-zinc-400'>{t`Role`}</span>
            <div className='flex flex-1 rounded-md border border-zinc-700 p-0.5'>
              {roles.map((shareRole: (typeof roles)[number]) => (
                <button
                  aria-pressed={role === shareRole}
                  className={cn(
                    'flex-1 rounded px-2 py-1 text-xs transition-colors',
                    role === shareRole
                      ? 'bg-zinc-700 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  )}
                  key={shareRole}
                  onClick={() => setRole(shareRole)}
                  type='button'>
                  {roleLabels[shareRole]}
                </button>
              ))}
            </div>
          </div>
          {sessionId && session && (
            <ul className='max-h-48 space-y-2 overflow-y-auto border-t border-zinc-700 pt-2'>
              {session.members.map((member) => (
                <li
                  key={member.id}
                  className='flex items-center justify-between gap-2 text-xs'>
                  <span className='truncate'>{member.name}</span>
                  {member.role === 'owner' || member.role === 'gm' ? (
                    <span>{member.role === 'owner' ? t`Owner` : t`GM`}</span>
                  ) : (
                    <Button
                      type='button'
                      size='sm'
                      variant='outline'
                      disabled={busy}
                      onClick={async () => {
                        try {
                          await changeMemberRole({
                            sessionId,
                            userId: member.id,
                            role:
                              member.role === 'player' ? 'viewer' : 'player',
                          });
                          await queryClient.invalidateQueries(
                            trpc.gameSession.get.queryOptions({ sessionId })
                          );
                          await queryClient.invalidateQueries(
                            trpc.map.sharedWith.queryOptions(mapId)
                          );
                        } catch (error) {
                          toast.error(t`Could not change role`, {
                            description:
                              error instanceof Error
                                ? error.message
                                : undefined,
                          });
                        }
                      }}>
                      {member.role === 'player' ? t`Player` : t`Viewer`}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className='flex justify-end gap-2'>
            <Button
              className='text-zinc-300 hover:bg-zinc-800'
              onClick={() => handleOpenChange(false)}
              size='sm'
              variant='ghost'>
              {t`Cancel`}
            </Button>
            <Button
              className='bg-emerald-600 text-emerald-950 hover:bg-emerald-500'
              disabled={busy || selectedUserIds.length === 0}
              onClick={handleConfirm}
              size='sm'>
              {sessionId ? t`Invite` : t`Share`}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
