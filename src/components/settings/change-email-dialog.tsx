import { useLingui } from '@lingui/react/macro';
import { Mail } from 'lucide-react';
import { useState } from 'react';
import { z } from 'zod';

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
  DialogTrigger,
} from '@/components/ui/dialog';
import { useAppForm } from '@/utils/form';

export function ChangeEmailDialog({ email }: { email: string }) {
  const { t } = useLingui();

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          title={t`Change email`}
          className='min-h-11 max-sm:w-11 sm:min-h-9 pointer-coarse:min-h-11'>
          <Mail />
          <span className='max-sm:sr-only'>{t`Change email`}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className='sm:max-w-md'>
        <EmailForm email={email} />
      </DialogContent>
    </Dialog>
  );
}

function EmailForm({ email }: { email: string }) {
  const { t } = useLingui();
  const [status, setStatus] = useState<'idle' | 'sent' | 'error'>('idle');
  const form = useAppForm({
    defaultValues: { newEmail: '' },
    validators: {
      onSubmit: z.object({
        newEmail: z
          .string()
          .trim()
          .pipe(z.email({ error: () => t`Enter a valid email address.` }))
          .refine((value) => value.toLowerCase() !== email.toLowerCase(), {
            error: () =>
              t`That’s your current email address. Enter the new one instead.`,
          }),
      }),
    },
    onSubmit: async ({ value }) => {
      setStatus('idle');
      try {
        const { error } = await authClient.changeEmail({
          newEmail: value.newEmail.trim(),
          callbackURL: '/settings?emailChange=1',
        });
        setStatus(error ? 'error' : 'sent');
      } catch {
        setStatus('error');
      }
    },
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {status === 'sent' ? t`Check your inbox` : t`Change email`}
        </DialogTitle>
        <DialogDescription className='wrap-anywhere'>
          {status === 'sent'
            ? t`Check ${email} first. Once you approve the change, we’ll send a second link to your new address.`
            : t`You’ll need access to both inboxes. We’ll send the first link to your current address.`}
        </DialogDescription>
      </DialogHeader>
      {status === 'sent' ? (
        <DialogFooter>
          <DialogClose asChild>
            <Button type='button'>{t`Close`}</Button>
          </DialogClose>
        </DialogFooter>
      ) : (
        <form
          className='grid gap-4'
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            form.handleSubmit();
          }}>
          <form.AppForm>
            <form.AppField name='newEmail'>
              {({ TextField }) => (
                <TextField
                  type='email'
                  label={t`New email address`}
                  autoComplete='email'
                  autoCapitalize='none'
                  spellCheck={false}
                />
              )}
            </form.AppField>
            {status === 'error' && (
              <p
                role='alert'
                className='text-sm text-destructive'>{t`We couldn’t send the link. Please try again.`}</p>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button type='button' variant='secondary'>{t`Close`}</Button>
              </DialogClose>
              <form.SubmitButton>{t`Send me the link`}</form.SubmitButton>
            </DialogFooter>
          </form.AppForm>
        </form>
      )}
    </>
  );
}
