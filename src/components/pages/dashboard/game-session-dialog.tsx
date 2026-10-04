import { t } from '@lingui/core/macro';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import { Swords } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { startSessionInputSchema } from '@/db/schemas/game-session/validation';
import { useAppForm } from '@/utils/form';

import { SessionMapPicker } from './session-map-picker';

export default function GameSessionDialog({
  trigger,
}: {
  trigger?: ReactElement;
}) {
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { mutateAsync: start, isPending } = useMutation(
    trpc.gameSession.start.mutationOptions()
  );

  const form = useAppForm({
    defaultValues: {
      name: '',
      sourceMapId: '',
    },
    validators: {
      onSubmit: startSessionInputSchema,
    },
    onSubmit: async ({ value: { name, sourceMapId } }) => {
      if (isPending) return;
      try {
        const session = await start({ name: name.trim(), sourceMapId });
        await queryClient.invalidateQueries({
          queryKey: trpc.gameSession.list.queryKey(),
        });
        setOpen(false);
        await navigate({
          to: '/session/$sessionId',
          params: { sessionId: session.sessionId },
        });
      } catch (error) {
        toast.error(t`Could not start session`, {
          description: error instanceof Error ? error.message : undefined,
        });
      }
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button
            aria-label='Play'
            className='rounded-full'
            type='button'
            variant='ghost'
            size='icon'>
            <Swords className='size-4' />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Set new session`}</DialogTitle>
        </DialogHeader>
        <form.AppForm>
          <form
            className='grid gap-4'
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              form.handleSubmit();
            }}
            noValidate>
            <form.AppField name='name'>
              {({ TextField }) => <TextField />}
            </form.AppField>
            <form.AppField name='sourceMapId'>
              {({ state, setValue }) =>
                open && (
                  <SessionMapPicker
                    value={state.value}
                    onChange={setValue}
                    disabled={isPending}
                  />
                )
              }
            </form.AppField>
            <form.SubmitButton disabled={isPending || form.state.isSubmitting}>
              {t`Start session`}
            </form.SubmitButton>
          </form>
        </form.AppForm>
      </DialogContent>
    </Dialog>
  );
}
