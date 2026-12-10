import type { ApiKey } from '@better-auth/api-key';
import { useLingui } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash } from 'lucide-react';
import { type Dispatch, type SetStateAction, useState } from 'react';

import { authClient } from '@/auth-client';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { formatDate } from '@/utils';

import { CreateApiKeyDialog } from './create-api-key-dialog';
import { DeleteApiKeyDialog } from './delete-api-key-dialog';

interface ApiKeysDialogProps {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function ApiKeysDialog({ open, setOpen }: ApiKeysDialogProps) {
  const { t } = useLingui();
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Pick<
    ApiKey,
    'id' | 'name'
  > | null>(null);

  const apiKeysQuery = useQuery({
    queryKey: ['apiKey', 'list'],
    queryFn: async () => {
      const { data, error } = await authClient.apiKey.list();
      if (error) throw new Error(error.code ?? error.message);
      return data;
    },
    enabled: open,
  });

  const apiKeys = apiKeysQuery.data?.apiKeys ?? [];

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && (createOpen || deleteTarget)) return;
          setOpen(nextOpen);
        }}>
        <DialogContent className='p-1.5 pt-4 sm:max-w-2xl sm:p-6'>
          <DialogHeader>
            <DialogTitle>{t`Manage API keys`}</DialogTitle>
            <DialogDescription>
              {t`Create and manage the API keys the ocli command line tool uses to call the API. They only work in development.`}
            </DialogDescription>
          </DialogHeader>
          {apiKeysQuery.isLoading ? (
            <div className='rounded-lg border border-dashed px-4 py-8 text-center text-base text-muted-foreground'>
              {t`Loading…`}
            </div>
          ) : apiKeysQuery.isError ? (
            <div className='flex min-h-24 flex-col items-center justify-center gap-3 rounded-lg border bg-destructive/10 p-4 text-center'>
              <div className='flex flex-col items-center gap-1'>
                <p className='text-sm font-medium text-destructive'>
                  {t`An error occurred while loading the data.`}
                </p>
                <p className='text-sm text-destructive/80'>
                  {apiKeysQuery.error.message}
                </p>
              </div>
              <Button
                type='button'
                variant='secondary'
                size='sm'
                onClick={() => apiKeysQuery.refetch()}>
                {t`Retry`}
              </Button>
            </div>
          ) : apiKeys.length ? (
            <ScrollArea className='max-h-105'>
              <div className='grid gap-4'>
                {apiKeys.map((key) => {
                  const createdLabel = formatDate(key.createdAt);
                  const expiresLabel = key.expiresAt
                    ? formatDate(key.expiresAt)
                    : null;
                  return (
                    <div
                      key={key.id}
                      className='grid gap-3 rounded-lg border p-4'>
                      <div className='flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between'>
                        <div className='min-w-0 space-y-0.5 sm:text-left'>
                          <p className='truncate text-sm font-medium'>
                            {key.name}
                          </p>
                          <p className='truncate font-mono text-sm text-muted-foreground'>
                            {key.start}
                          </p>
                          <p className='text-xs text-muted-foreground'>
                            {t`Created ${createdLabel}`}
                            {' · '}
                            {expiresLabel
                              ? t`Expires ${expiresLabel}`
                              : t`Never expires`}
                          </p>
                        </div>
                        <div className='grid items-center justify-center gap-2 sm:flex'>
                          <Button
                            type='button'
                            variant='ghost'
                            onClick={() => setDeleteTarget(key)}>
                            <Trash />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          ) : (
            <div className='rounded-lg border border-dashed px-4 py-8 text-center text-base text-muted-foreground'>
              {t`No API keys yet.`}
            </div>
          )}
          <DialogFooter className='gap-2'>
            <DialogClose asChild>
              <Button type='button' variant='secondary'>
                {t`Close`}
              </Button>
            </DialogClose>
            <Button type='button' onClick={() => setCreateOpen((o) => !o)}>
              <Plus />
              {t`Add API key`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <CreateApiKeyDialog open={createOpen} setOpen={setCreateOpen} />
      {deleteTarget && (
        <DeleteApiKeyDialog
          open
          onClose={() => setDeleteTarget(null)}
          apiKey={deleteTarget}
        />
      )}
    </>
  );
}
