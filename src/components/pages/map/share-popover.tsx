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

export function SharePopover({ mapId }: { mapId: string }) {
  const { t } = useLingui();
  const { queryClient, trpc } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const [open, setOpen] = useState(false);
  const [role, setRole] = useState<ShareRole>('viewer');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [searchText, setSearchText] = useState('');

  const debouncedSearch = useDebounce(searchText, 300);

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setSearchText('');
      setSelectedUserIds([]);
    }
  };

  const { data: users } = useQuery({
    ...trpc.user.search.queryOptions(
      debouncedSearch ? { search: debouncedSearch } : {}
    ),
    enabled: open,
    placeholderData: keepPreviousData,
  });
  const { isPending: sharing, mutateAsync: share } = useMutation(
    trpc.map.share.mutationOptions()
  );

  const roleLabels = {
    gm: t`GM`,
    player: t`Player`,
    viewer: t`Viewer`,
  };

  const userOptions = (users ?? []).map((user) => ({
    label: user.name,
    value: user.id,
  }));

  const handleConfirm = async () => {
    if (selectedUserIds.length === 0) return;

    try {
      const result = await share({ mapId, role, userIds: selectedUserIds });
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
          className='border-zinc-700 bg-transparent px-2 text-zinc-200 hover:bg-zinc-800 sm:px-3'
          size='sm'
          variant='outline'>
          <Share2 className='size-4' />
          <span className='hidden sm:inline'>{t`Share`}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='start'
        className='w-72 border-zinc-800 bg-[#111418] p-3 text-zinc-200'>
        <div className='space-y-3'>
          <div>
            <div className='text-sm font-semibold'>{t`Share map`}</div>
            <p className='text-xs text-zinc-400'>
              {t`Select users to share this map with.`}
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
              {SHARE_ROLES.map((shareRole) => (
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
              disabled={sharing || selectedUserIds.length === 0}
              onClick={handleConfirm}
              size='sm'>
              {t`Share`}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
