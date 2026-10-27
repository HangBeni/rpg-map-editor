import { useLingui } from '@lingui/react/macro';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import {
  type Dispatch,
  type SetStateAction,
  useDeferredValue,
  useEffect,
} from 'react';
import { toast } from 'sonner';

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
  updateUsernameSchema,
  usernameSchema,
} from '@/db/schemas/auth/validation';
import { useAppForm } from '@/utils/form';

interface UpdateUsernameDialogProps {
  username: string | null;
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function UpdateUsernameDialog({
  username,
  open,
  setOpen,
}: UpdateUsernameDialogProps) {
  const { t, i18n } = useLingui();
  const queryClient = useQueryClient();
  const { trpc } = useRouteContext({ from: '/_protected' });

  const update = useMutation(
    trpc.user.updateUsername.mutationOptions({
      onSuccess: async () => {
        toast.success(t`Username updated`);
        await queryClient.invalidateQueries({
          queryKey: trpc.user.me.queryKey(),
        });
        setOpen(false);
      },
    })
  );

  const form = useAppForm({
    defaultValues: { username: username ?? '' },
    validators: { onSubmit: updateUsernameSchema },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync(value);
      } catch (error) {
        if (!Error.isError(error)) return;
        // The live indicator already flags a taken username; this covers the
        // rare case where it is taken between the check and the submit.
        toast.error(t`Error during updating the username`, {
          description: error.message,
        });
      }
    },
  });

  useEffect(() => {
    // Re-validate on language change so error messages are shown in the
    // correct language (TanStack Form doesn't re-render on language change).
    if (form.state.submissionAttempts) {
      form.validate('submit');
    }
  }, [form, i18n.locale, form.validate, form.state.submissionAttempts]);

  useEffect(() => {
    if (!open) form.reset({ username: username ?? '' });
  }, [form, open, username, form.reset]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Change username`}</DialogTitle>
          <DialogDescription>
            {t`Your username is the unique handle you sign in with.`}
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
            <form.AppField name='username'>
              {({ TextField }) => (
                <TextField
                  label={t`Username`}
                  placeholder={t`your_username`}
                  autoComplete='off'
                  disabled={update.isPending}
                />
              )}
            </form.AppField>
            <form.Subscribe selector={(s) => s.values.username}>
              {(value) => (
                <UsernameAvailability
                  value={value}
                  current={username ?? undefined}
                />
              )}
            </form.Subscribe>
            <DialogFooter className='gap-2'>
              <DialogClose asChild>
                <Button
                  type='button'
                  variant='secondary'
                  disabled={update.isPending}>
                  {t`Close`}
                </Button>
              </DialogClose>
              <form.SubmitButton
                className='w-full sm:w-auto'
                disabled={update.isPending}>
                {t`Save`}
              </form.SubmitButton>
            </DialogFooter>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Live availability feedback. `useDeferredValue` coalesces rapid typing so the
 * check only runs once the user pauses; it stays hidden until the value is a
 * valid, non-current username.
 */
function UsernameAvailability({
  value,
  current,
}: {
  value: string;
  current?: string;
}) {
  const { t } = useLingui();
  const { trpc } = useRouteContext({ from: '/_protected' });
  const deferred = useDeferredValue(value);
  const trimmed = deferred.trim();
  const isOwn = !!current && trimmed.toLowerCase() === current.toLowerCase();
  const shouldCheck = !isOwn && usernameSchema.safeParse(trimmed).success;

  const { data, isPending } = useQuery(
    trpc.user.usernameAvailability.queryOptions(
      { username: trimmed },
      {
        enabled: shouldCheck,
      }
    )
  );

  if (isOwn) {
    return (
      <p className='text-sm text-muted-foreground'>
        {t`This is your current username`}
      </p>
    );
  }
  if (!shouldCheck) return null;
  if (isPending) {
    return (
      <p className='text-sm text-muted-foreground'>
        {t`Checking availability…`}
      </p>
    );
  }
  if (data?.available) {
    return (
      <p className='text-sm text-emerald-600'>{t`Username is available`}</p>
    );
  }
  return (
    <p className='text-sm font-medium text-destructive'>
      {t`That username is already taken`}
    </p>
  );
}
