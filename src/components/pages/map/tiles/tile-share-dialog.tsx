import { useLingui } from '@lingui/react/macro';
import { useSelector } from '@tanstack/react-form';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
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
import { useUnsavedChangesBlocker } from '@/hooks/use-unsaved-changes-blocker';
import { useAppForm } from '@/utils/form';
import { getUserDisplayLabel } from '@/utils/name';

export function TileShareDialog({
  tile,
  onClose,
}: {
  tile: TileDefinition;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const shared = useQuery(
    trpc.tileDefinition.sharedWith.queryOptions({ tileId: tile.id })
  );
  const users = useQuery(
    trpc.user.search.queryOptions(
      { search: debouncedSearch },
      {
        placeholderData: keepPreviousData,
      }
    )
  );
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
  const form = useAppForm({
    defaultValues: {
      users: shared.data ?? ([] as { id: string; name: string }[]),
    },
    onSubmit: async ({ value }) => {
      if (access.isPending || !shared.data || shared.isError) return;
      const selectedIds = value.users.map((user) => user.id);
      const sharedIds = new Set(shared.data.map((user) => user.id));
      if (
        selectedIds.length === sharedIds.size &&
        selectedIds.every((id) => sharedIds.has(id))
      )
        return;
      try {
        await access.mutateAsync({ tileId: tile.id, userIds: selectedIds });
      } catch (error) {
        toast.error(t`Could not update tile access`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const selection = useSelector(form.store, (state) => state.values.users);
  const formDirty = useSelector(form.store, (state) => state.isDirty);
  // The form is created before the shared-with query resolves; sync it once
  // so an untouched dialog does not report changes.
  useEffect(() => {
    if (shared.data && !formDirty) form.reset({ users: shared.data });
  }, [shared.data, formDirty, form]);
  const selectedIds = selection.map((user) => user.id);
  const sharedIds = new Set((shared.data ?? []).map((user) => user.id));
  const hasChanges =
    selectedIds.length !== sharedIds.size ||
    selectedIds.some((id) => !sharedIds.has(id));
  const {
    blockerOpen,
    requestClose,
    cancel: cancelBlocker,
    confirm: confirmBlocker,
  } = useUnsavedChangesBlocker(() => hasChanges, onClose);
  const availableUsers = new Map(
    [...selection, ...(shared.data ?? []), ...(users.data ?? [])].map(
      (user) => [user.id, user]
    )
  );

  return (
    <>
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open && !access.isPending) requestClose();
        }}>
        <DialogContent showCloseButton={!access.isPending}>
          <DialogHeader>
            <DialogTitle>{t`Share ${tile.name}`}</DialogTitle>
            <DialogDescription>
              {t`Selected users can see and use this tile. Only you can edit, delete, or share it. Save changes to update access.`}
            </DialogDescription>
          </DialogHeader>
          <form.Form
            form={form}
            className='space-y-4'
            submitDisabled={
              access.isPending || !shared.data || shared.isError || !hasChanges
            }>
            {shared.isError || users.isError ? (
              <div role='alert' className='space-y-2 text-sm'>
                <p>{t`Could not load users`}</p>
                <Button
                  type='button'
                  variant='outline'
                  onClick={async () => {
                    await Promise.all([shared.refetch(), users.refetch()]);
                  }}>
                  {t`Retry`}
                </Button>
              </div>
            ) : shared.isPending ? (
              <p className='text-sm text-muted-foreground'>{t`Loading...`}</p>
            ) : (
              <form.AppField name='users'>
                {(field) => (
                  <MultiSelect
                    type='button'
                    aria-label={t`Share with...`}
                    enableSearch
                    modalPopover
                    disabled={access.isPending}
                    onSearchChange={setSearch}
                    onValueChange={(ids) =>
                      field.handleChange(
                        ids.flatMap((id) => {
                          const user = availableUsers.get(id);
                          return user ? [user] : [];
                        })
                      )
                    }
                    options={[...availableUsers.values()].map((user) => ({
                      label: getUserDisplayLabel(user),
                      value: user.id,
                    }))}
                    placeholder={t`Search users...`}
                    value={field.state.value.map((user) => user.id)}
                  />
                )}
              </form.AppField>
            )}
            <DialogFooter>
              <Button
                type='button'
                variant='ghost'
                disabled={access.isPending}
                onClick={() => requestClose()}>
                {t`Cancel`}
              </Button>
              <form.SubmitButton
                disabled={
                  access.isPending ||
                  shared.isPending ||
                  shared.isError ||
                  !hasChanges
                }>
                {access.isPending ? t`Saving…` : t`Save changes`}
              </form.SubmitButton>
            </DialogFooter>
          </form.Form>
        </DialogContent>
      </Dialog>
      <BlockerDialog
        open={blockerOpen}
        onCancel={cancelBlocker}
        onProceed={confirmBlocker}
        title={t`Discard unsaved changes?`}
        confirmLabel={t`Discard changes`}
        destructive
      />
    </>
  );
}
