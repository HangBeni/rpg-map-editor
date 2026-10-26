import { useLingui } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import { type Dispatch, type SetStateAction, useEffect } from 'react';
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
import { updateNameSchema } from '@/db/schemas/auth/validation';
import { useAppForm } from '@/utils/form';

interface UpdateNameDialogProps {
  name: string;
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function UpdateNameDialog({
  name,
  open,
  setOpen,
}: UpdateNameDialogProps) {
  const { t, i18n } = useLingui();
  const queryClient = useQueryClient();
  const { trpc } = useRouteContext({ from: '/_protected' });

  const update = useMutation(
    trpc.user.updateName.mutationOptions({
      onSuccess: async () => {
        toast.success(t`Name updated`);
        await queryClient.invalidateQueries({
          queryKey: trpc.user.me.queryKey(),
        });
        setOpen(false);
      },
    })
  );

  const form = useAppForm({
    defaultValues: { name },
    validators: { onSubmit: updateNameSchema },
    onSubmit: async ({ value }) => {
      try {
        await update.mutateAsync(value);
      } catch (error) {
        if (!Error.isError(error)) return;
        toast.error(t`Error during updating the name`, {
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
    if (!open) form.reset();
  }, [form, open, form.reset]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className='sm:max-w-106.25'>
        <DialogHeader>
          <DialogTitle>{t`Change name`}</DialogTitle>
          <DialogDescription>
            {t`Your name is shown to other users. It can be the same as anyone else's.`}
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
                  label={t`Name`}
                  placeholder={t`Your name`}
                  autoComplete='name'
                  disabled={update.isPending}
                />
              )}
            </form.AppField>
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
