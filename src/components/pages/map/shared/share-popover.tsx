import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { Share2, X } from 'lucide-react';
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
import { useAppForm } from '@/utils/form';
import { getUserDisplayLabel } from '@/utils/name';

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
  const [searchText, setSearchText] = useState<string | undefined>(undefined);

  const debouncedSearch = useDebounce(searchText, 300);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchText(undefined);
      form.reset(
        { role: form.state.values.role, userIds: [] },
        { keepDefaultValues: true }
      );
    }
  };

  const { data: users } = useQuery(
    trpc.user.search.queryOptions(
      { search: debouncedSearch },
      {
        enabled: open,
        placeholderData: keepPreviousData,
      }
    )
  );
  const { mutateAsync: share, isPending: sharing } = useMutation(
    trpc.map.share.mutationOptions()
  );

  const { mutateAsync: invite, isPending: inviting } = useMutation(
    trpc.gameSession.invite.mutationOptions()
  );
  const { mutateAsync: changeMemberRole, isPending: changingRole } =
    useMutation(trpc.gameSession.setRole.mutationOptions());
  const { mutateAsync: revokeMember, isPending: revoking } = useMutation(
    trpc.gameSession.revoke.mutationOptions()
  );
  const { data: session } = useQuery(
    trpc.gameSession.get.queryOptions(
      { sessionId: sessionId ?? '' },
      {
        enabled: open && !!sessionId,
      }
    )
  );
  const { data: sharedMembers } = useQuery(
    trpc.map.sharedWith.queryOptions(mapId, {
      enabled: open && !sessionId,
    })
  );
  const busy = sharing || inviting || changingRole || revoking;
  const roles = sessionId
    ? SHARE_ROLES.filter((role) => role !== 'gm')
    : SHARE_ROLES;
  const roleLabels = {
    gm: t`GM`,
    player: t`Player`,
    viewer: t`Viewer`,
  };

  const excludedIds = new Set(
    (sessionId ? session?.members : sharedMembers)?.map(
      (member) => member.id
    ) ?? []
  );
  const userOptions = (users ?? [])
    .filter((user) => !excludedIds.has(user.id))
    .map((user) => ({
      label: getUserDisplayLabel(user),
      value: user.id,
    }));

  const form = useAppForm({
    defaultValues: { role: 'viewer' as ShareRole, userIds: [] as string[] },
    onSubmit: async ({ value: { role, userIds: selectedUserIds } }) => {
      if (busy || selectedUserIds.length === 0) return;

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
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const { role, userIds: selectedUserIds } = useSelector(
    form.store,
    (state) => state.values
  );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          aria-label={sessionId ? t`Invite to session` : t`Share map`}
          size={sessionId ? 'icon' : 'default'}
          variant='ghost'
          className='bg-transparent'>
          <Share2 className='size-4' />
          <span className='hidden sm:inline'>{sessionId ? `` : t`Share`}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        className='w-72 border-border bg-popover p-3 text-foreground'>
        <form.Form form={form} className='space-y-3' submitDisabled={busy}>
          <div>
            <div className='text-sm font-semibold'>
              {sessionId ? t`Session members` : t`Share map`}
            </div>
            <p className='text-xs text-muted-foreground'>
              {sessionId
                ? t`Invite users to every map in this session.`
                : t`Select users to share this map with.`}
            </p>
          </div>
          <form.AppField name='userIds'>
            {(field) => (
              <MultiSelect
                className='border-input bg-background text-foreground'
                enableSearch
                onSearchChange={setSearchText}
                onValueChange={field.handleChange}
                options={userOptions}
                placeholder={t`Search users...`}
                value={field.state.value}
                disabled={busy}
                type='button'
              />
            )}
          </form.AppField>
          <div className='flex items-center gap-2'>
            <span className='text-xs font-medium text-muted-foreground'>{t`Role`}</span>
            <form.AppField name='role'>
              {(field) => (
                <div className='flex flex-1 rounded-md border border-input p-0.5'>
                  {roles.map((shareRole: (typeof roles)[number]) => (
                    <button
                      aria-pressed={role === shareRole}
                      className={cn(
                        'flex-1 rounded px-2 py-1 text-xs transition-colors',
                        role === shareRole
                          ? 'bg-accent text-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                      key={shareRole}
                      onClick={() => field.handleChange(shareRole)}
                      disabled={busy}
                      type='button'>
                      {roleLabels[shareRole]}
                    </button>
                  ))}
                </div>
              )}
            </form.AppField>
          </div>
          {sessionId && session && (
            <ul className='max-h-48 space-y-2 overflow-y-auto border-t border-input pt-2'>
              {session.members.map((member) => (
                <li
                  key={member.id}
                  className='flex items-center justify-between gap-2 text-xs'>
                  <span className='min-w-0 wrap-break-word'>
                    {getUserDisplayLabel(member)}
                  </span>
                  {member.role === 'owner' || member.role === 'gm' ? (
                    <span>{member.role === 'owner' ? t`Owner` : t`GM`}</span>
                  ) : (
                    <div className='flex shrink-0 items-center gap-1'>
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
                              description: Error.isError(error)
                                ? error.message
                                : undefined,
                            });
                          }
                        }}>
                        {member.role === 'player' ? t`Player` : t`Viewer`}
                      </Button>
                      <Button
                        type='button'
                        size='sm'
                        variant='ghost'
                        aria-label={t`Revoke ${getUserDisplayLabel(member)}`}
                        disabled={busy}
                        onClick={async () => {
                          try {
                            await revokeMember({
                              sessionId,
                              userId: member.id,
                            });
                            await queryClient.invalidateQueries(
                              trpc.gameSession.get.queryOptions({ sessionId })
                            );
                            await queryClient.invalidateQueries(
                              trpc.map.sharedWith.queryOptions(mapId)
                            );
                          } catch (error) {
                            toast.error(t`Could not revoke user`, {
                              description: Error.isError(error)
                                ? error.message
                                : undefined,
                            });
                          }
                        }}>
                        <X />
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className='flex justify-end gap-2'>
            <Button
              className='text-foreground hover:bg-accent'
              onClick={() => handleOpenChange(false)}
              type='button'
              size='sm'
              variant='ghost'>
              {t`Cancel`}
            </Button>
            <form.SubmitButton
              className='bg-primary text-primary-foreground hover:bg-primary/90'
              disabled={busy || selectedUserIds.length === 0}
              size='sm'>
              {sessionId ? t`Invite` : t`Share`}
            </form.SubmitButton>
          </div>
        </form.Form>
      </PopoverContent>
    </Popover>
  );
}
