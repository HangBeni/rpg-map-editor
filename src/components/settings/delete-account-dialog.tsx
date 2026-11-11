import { useLingui } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Dispatch, SetStateAction } from 'react';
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
import { currentUserDeleteSchema } from '@/db/schemas/auth/validation';
import { useFormLocaleValidation } from '@/hooks/use-form-locale-validation';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';

interface DeleteAccountDialogProps {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function DeleteAccountDialog({
  open,
  setOpen,
}: DeleteAccountDialogProps) {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const deleteUser = useMutation({
    mutationFn: async (values: { password: string }) => {
      const { error } = await authClient.deleteUser({
        password: values.password,
      });
      if (error) throw new Error(error.code ?? error.message);
    },
    onSuccess: async () => {
      toast.success(t`Account deleted`);
      queryClient.removeQueries();
      await navigate({ to: '/' });
      setOpen(false);
    },
  });

  const form = useAppForm({
    defaultValues: { password: '' },
    validators: { onSubmit: currentUserDeleteSchema },
    onSubmit: async ({ value }) => {
      try {
        await deleteUser.mutateAsync(value);
      } catch (error) {
        if (!Error.isError(error)) return;
        toast.error(t`Error during deleting the account`, {
          description: getAuthClientErrorMessage(error.message),
        });
      }
    },
  });

  useFormLocaleValidation(form, i18n.locale);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) form.reset();
      }}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Delete account`}</DialogTitle>
          <DialogDescription>
            {t`Permanently delete your account and remove your active sessions.`}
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
            <form.AppField name='password'>
              {({ PasswordField }) => (
                <PasswordField
                  autoComplete='current-password'
                  disabled={deleteUser.isPending}
                  label={t`Current password`}
                />
              )}
            </form.AppField>
            <DialogFooter className='gap-2'>
              <DialogClose asChild>
                <Button
                  type='button'
                  variant='secondary'
                  disabled={deleteUser.isPending}>
                  {t`Close`}
                </Button>
              </DialogClose>
              <form.SubmitButton
                variant='destructive'
                disabled={deleteUser.isPending}>
                {t`Delete account`}
              </form.SubmitButton>
            </DialogFooter>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}
