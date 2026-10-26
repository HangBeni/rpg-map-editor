import { useLingui } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouteContext } from '@tanstack/react-router';
import type { Dispatch, SetStateAction } from 'react';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';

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
import { updateAvatar } from '@/server/update-avatar';
import { useAppForm } from '@/utils/form';

interface UpdatePictureDialogProps {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
}

export function UpdatePictureDialog({
  open,
  setOpen,
}: UpdatePictureDialogProps) {
  const { t, i18n } = useLingui();
  const queryClient = useQueryClient();
  const { trpc } = useRouteContext({ from: '/_protected' });

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.append('file', file);
      return await updateAvatar({ data });
    },
    onSuccess: async () => {
      toast.success(t`Profile picture updated`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: trpc.user.me.queryKey() }),
        queryClient.invalidateQueries({ queryKey: ['user'] }),
      ]);
      setOpen(false);
    },
    onError: (error) => {
      toast.error(t`Error during updating the profile picture`, {
        description: error.message,
      });
    },
  });

  const form = useAppForm({
    defaultValues: { files: [] as File[] },
    validators: {
      onSubmit: z.object({
        files: z
          .array(z.file())
          .min(1, { error: () => t`Select an image` })
          .max(1, { error: () => t`Select a single image` }),
      }),
    },
    onSubmit: async ({ value }) => {
      try {
        await upload.mutateAsync(value.files[0]!);
      } catch {
        // Handled by the mutation onError toast.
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
          <DialogTitle>{t`Update picture`}</DialogTitle>
          <DialogDescription>{t`Update your profile picture.`}</DialogDescription>
        </DialogHeader>
        <form
          className='grid gap-4'
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            form.handleSubmit();
          }}>
          <form.AppForm>
            <form.AppField name='files'>
              {({ FileField }) => (
                <FileField
                  allowed={['.jpeg', '.jpg', '.png', '.webp']}
                  disabled={upload.isPending}
                />
              )}
            </form.AppField>
            <DialogFooter className='gap-2'>
              <DialogClose asChild>
                <Button
                  type='button'
                  variant='secondary'
                  disabled={upload.isPending}>
                  {t`Close`}
                </Button>
              </DialogClose>
              <form.SubmitButton
                className='w-full sm:w-auto'
                disabled={upload.isPending}>
                {t`Save`}
              </form.SubmitButton>
            </DialogFooter>
          </form.AppForm>
        </form>
      </DialogContent>
    </Dialog>
  );
}
