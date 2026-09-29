import { useLingui } from '@lingui/react/macro';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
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
import type { TileDefinition } from '@/db/schemas/tile-definition/validation';
import { useDebounce } from '@/hooks/use-debounce';

export function TileShareDialog({
  tile,
  onClose,
}: {
  tile: TileDefinition;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected/map/$id',
  });
  const [search, setSearch] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<
    { id: string; name: string }[] | null
  >(null);
  const debouncedSearch = useDebounce(search, 300);
  const shared = useQuery(
    trpc.tileDefinition.sharedWith.queryOptions({ tileId: tile.id })
  );
  const users = useQuery({
    ...trpc.user.search.queryOptions({ search: debouncedSearch }),
    placeholderData: keepPreviousData,
  });
  const access = useMutation(
    trpc.tileDefinition.setAccess.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries(
            trpc.tileDefinition.sharedWith.queryOptions({ tileId: tile.id })
          ),
          queryClient.invalidateQueries({
            queryKey: trpc.tileDefinition.list.pathKey(),
          }),
        ]);
        onClose();
      },
    })
  );
  const selection = selectedUsers ?? shared.data ?? [];
  const selectedIds = selection.map((user) => user.id);
  const sharedIds = new Set((shared.data ?? []).map((user) => user.id));
  const hasChanges =
    selectedIds.length !== sharedIds.size ||
    selectedIds.some((id) => !sharedIds.has(id));
  const availableUsers = new Map(
    [...selection, ...(shared.data ?? []), ...(users.data ?? [])].map(
      (user) => [user.id, user]
    )
  );

  const save = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (access.isPending || !shared.data || shared.isError || !hasChanges)
      return;
    try {
      await access.mutateAsync({ tileId: tile.id, userIds: selectedIds });
    } catch (error) {
      toast.error(t`Could not update tile access`, {
        description: error instanceof Error ? error.message : undefined,
      });
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !access.isPending) onClose();
      }}>
      <DialogContent showCloseButton={!access.isPending}>
        <DialogHeader>
          <DialogTitle>{t`Share ${tile.name}`}</DialogTitle>
          <DialogDescription>
            {t`Selected users can see and use this tile. Only you can edit, delete, or share it. Save changes to update access.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className='space-y-4'>
          {shared.isError || users.isError ? (
            <div role='alert' className='space-y-2 text-sm'>
              <p>{t`Could not load users`}</p>
              <Button
                type='button'
                variant='outline'
                onClick={() => {
                  void shared.refetch();
                  void users.refetch();
                }}>
                {t`Retry`}
              </Button>
            </div>
          ) : shared.isPending ? (
            <p className='text-sm text-muted-foreground'>{t`Loading...`}</p>
          ) : (
            <MultiSelect
              type='button'
              aria-label={t`Share with...`}
              enableSearch
              modalPopover
              disabled={access.isPending}
              onSearchChange={setSearch}
              onValueChange={(ids) =>
                setSelectedUsers(
                  ids.flatMap((id) => {
                    const user = availableUsers.get(id);
                    return user ? [user] : [];
                  })
                )
              }
              options={[...availableUsers.values()].map((user) => ({
                label: user.name,
                value: user.id,
              }))}
              placeholder={t`Search users...`}
              value={selectedIds}
            />
          )}
          <DialogFooter>
            <Button
              type='button'
              variant='ghost'
              disabled={access.isPending}
              onClick={onClose}>
              {t`Cancel`}
            </Button>
            <Button
              type='submit'
              disabled={
                access.isPending ||
                shared.isPending ||
                shared.isError ||
                !hasChanges
              }>
              {access.isPending ? t`Saving…` : t`Save changes`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
