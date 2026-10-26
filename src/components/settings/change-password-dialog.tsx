import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { type Dispatch, type SetStateAction, useEffect } from 'react';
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
  changeCurrentUserPasswordSchema,
  createDefaultChangeCurrentUserPassword,
  type ChangeCurrentUserPassword,
} from '@/db/schemas/auth/validation';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';

interface ChangePasswordDialogProps {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function ChangePasswordDialog({
  open,
  setOpen,
}: ChangePasswordDialogProps) {
  const { t, i18n } = useLingui();

  const changePassword = useMutation({
    mutationFn: async (values: ChangeCurrentUserPassword) => {
      const { error } = await authClient.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      if (error) throw new Error(error.code);
    },
    onSuccess: () => {
      toast.success(t`Password changed`);
      form.reset();
      setOpen(false);
    },
  });

  const form = useAppForm({
    defaultValues: createDefaultChangeCurrentUserPassword(),
    validators: { onSubmit: changeCurrentUserPasswordSchema },
    onSubmit: async ({ value }) => {
      try {
        await changePassword.mutateAsync(value);
      } catch (error) {
        if (!Error.isError(error)) return;
        toast.error(t`Error during changing the password`, {
          description: getAuthClientErrorMessage(error.message),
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

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Change password`}</DialogTitle>
          <DialogDescription>
            {t`Change your password for future sign-ins.`}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}
          className='grid gap-4'>
          <form.AppForm>
            <form.AppField name='currentPassword'>
              {({ PasswordField }) => (
                <PasswordField
                  label={t`Current password`}
                  placeholder={t`Current password`}
                  autoComplete='current-password'
                />
              )}
            </form.AppField>
            <form.AppField name='newPassword'>
              {({ PasswordField }) => (
                <PasswordField
                  label={t`New password`}
                  placeholder={t`New password`}
                  autoComplete='new-password'
                />
              )}
            </form.AppField>
            <form.AppField name='newPasswordConfirmation'>
              {({ PasswordField }) => (
                <PasswordField
                  label={t`New password again`}
                  placeholder={t`New password again`}
                  autoComplete='new-password'
                />
              )}
            </form.AppField>
            <DialogFooter className='gap-2'>
              <DialogClose asChild>
                <Button type='button' variant='secondary'>
                  {t`Close`}
                </Button>
              </DialogClose>
              <form.SubmitButton>{t`Save`}</form.SubmitButton>
            </DialogFooter>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}
