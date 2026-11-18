import type { ApiKey } from '@better-auth/api-key';
import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { addDays, differenceInCalendarDays } from 'date-fns';
import { Check, Copy } from 'lucide-react';
import { type Dispatch, type SetStateAction, useState } from 'react';
import { toast } from 'sonner';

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
import {
  type CreateApiKey,
  createApiKeySchema,
  createDefaultApiKey,
} from '@/db/schemas/auth/validation';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';

interface CreateApiKeyDialogProps {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function CreateApiKeyDialog({ open, setOpen }: CreateApiKeyDialogProps) {
  const { t } = useLingui();
  const [createdKey, setCreatedKey] = useState<ApiKey | null>(null);
  const [copied, setCopied] = useState(false);

  const createKey = useMutation({
    mutationFn: async (values: CreateApiKey) => {
      let expiresIn: number | undefined;
      if (values.expiresAt) {
        const days = differenceInCalendarDays(values.expiresAt, new Date());
        expiresIn = days * 86400;
      }
      const { data, error } = await authClient.apiKey.create({
        name: values.name,
        expiresIn,
      });
      if (error) throw new Error(error.code ?? error.message);
      return data;
    },
    onSuccess: (data) => {
      toast.success(t`API key created`);
      setCreatedKey(data);
    },
  });

  const form = useAppForm({
    defaultValues: createDefaultApiKey(),
    validators: { onSubmit: createApiKeySchema },
    onSubmit: async ({ value }) => {
      try {
        await createKey.mutateAsync(value);
      } catch (error) {
        if (!Error.isError(error)) return;
        toast.error(t`Error during creating the API key`, {
          description: getAuthClientErrorMessage(error.message),
        });
      }
    },
  });

  const close = (nextOpen: boolean) => {
    if (!nextOpen) {
      form.reset();
      setCreatedKey(null);
      setCopied(false);
    }
    setOpen(nextOpen);
  };

  const copyKey = async () => {
    if (!createdKey?.key || copied) return;
    await navigator.clipboard.writeText(createdKey.key);
    setCopied(true);
    toast.success(t`API key copied to clipboard`);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className='sm:max-w-lg'>
        {createdKey ? (
          <>
            <DialogHeader>
              <DialogTitle>{t`API key created`}</DialogTitle>
              <DialogDescription>
                {t`Copy and save your API key now. You won't be able to see it again.`}
              </DialogDescription>
            </DialogHeader>
            <div className='flex min-w-0 flex-col gap-2 sm:flex-row sm:items-stretch'>
              <code className='flex min-w-0 flex-1 items-center overflow-x-auto rounded-md border bg-muted/50 px-3 py-2 font-mono text-sm'>
                {createdKey.key}
              </code>
              <Button
                type='button'
                variant='outline'
                size='default'
                className='shrink-0'
                onClick={copyKey}>
                {copied ? <Check /> : <Copy />}
                {t`Copy`}
              </Button>
            </div>
            <DialogFooter className='gap-2'>
              <Button
                type='button'
                variant='secondary'
                onClick={() => close(false)}>
                {t`Close`}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t`Add API key`}</DialogTitle>
              <DialogDescription>
                {t`API keys let the ocli command line tool call the API on your behalf. They are only available in development.`}
              </DialogDescription>
            </DialogHeader>
            <form
              className='grid gap-4'
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                form.handleSubmit();
              }}>
              <form.AppForm>
                <form.AppField name='name'>
                  {({ TextField }) => (
                    <TextField
                      disabled={createKey.isPending}
                      label={t`Name`}
                      placeholder={t`e.g. ocli`}
                    />
                  )}
                </form.AppField>
                <form.AppField name='expiresAt'>
                  {({ DateField }) => (
                    <DateField
                      disabled={createKey.isPending}
                      optional
                      label={t`Expiration date`}
                      calendarProps={{
                        disabled: (d: Date) => {
                          const now = Date.now();
                          const t = d.getTime();
                          return (
                            t < addDays(now, 1).getTime() ||
                            t > addDays(now, 365).getTime()
                          );
                        },
                      }}
                    />
                  )}
                </form.AppField>
                <DialogFooter className='gap-2'>
                  <DialogClose asChild>
                    <Button
                      type='button'
                      variant='secondary'
                      disabled={createKey.isPending}>
                      {t`Close`}
                    </Button>
                  </DialogClose>
                  <form.SubmitButton loading={createKey.isPending}>
                    {t`Create`}
                  </form.SubmitButton>
                </DialogFooter>
              </form.AppForm>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
