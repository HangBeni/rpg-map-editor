import { t } from '@lingui/core/macro';
import { useMutation } from '@tanstack/react-query';
import {
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { Swords } from 'lucide-react';
import { type ReactElement, useState } from 'react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { startSessionInputSchema } from '@/db/schemas/game-session/validation';
import { getFieldErrorMessage } from '@/utils/form-errors';
import { useAppForm } from '@/utils/form';

import { SessionMapPicker } from './session-map-picker';
import { SessionMembersDialog } from './session-members-dialog';

export default function GameSessionDialog({
  trigger,
}: {
  trigger?: ReactElement;
}) {
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(null);
  const { mutateAsync: start, isPending } = useMutation(
    trpc.gameSession.start.mutationOptions()
  );

  const form = useAppForm({
    defaultValues: {
      name: '',
      sourceMapId: '',
      allowGuests: false,
    },
    validators: {
      onSubmit: startSessionInputSchema,
    },
    onSubmit: async ({ value: { name, sourceMapId, allowGuests } }) => {
      if (isPending) return;
      try {
        const session = await start({
          name: name.trim(),
          sourceMapId,
          allowGuests,
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.gameSession.list.queryKey(),
        });
        // Reset before the members dialog so the blocker below stays idle.
        form.reset();
        setOpen(false);
        setCreatedSessionId(session.sessionId);
      } catch (error) {
        toast.error(t`Could not start session`, {
          description: Error.isError(error) ? error.message : undefined,
        });
      }
    },
  });
  const { proceed, reset, status } = useBlocker({
    shouldBlockFn: () => form.state.isDirty,
    enableBeforeUnload: () => form.state.isDirty,
    withResolver: true,
  });

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) form.reset();
        }}>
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
          <form.Form form={form} className='grid gap-4' noValidate>
            <form.AppField name='name'>
              {({ TextField }) => <TextField label={t`Session name`} />}
            </form.AppField>
            <form.AppField name='sourceMapId'>
              {(field) =>
                open && (
                  <SessionMapPicker
                    value={field.state.value}
                    onChange={field.setValue}
                    disabled={isPending}
                    error={getFieldErrorMessage(field)}
                  />
                )
              }
            </form.AppField>
            <form.AppField name='allowGuests'>
              {({ CheckboxField }) => (
                <CheckboxField label={t`Allow guests`} optional />
              )}
            </form.AppField>
            <form.SubmitButton disabled={isPending || form.state.isSubmitting}>
              {t`Start session`}
            </form.SubmitButton>
          </form.Form>
        </DialogContent>
      </Dialog>
      <SessionMembersDialog
        open={!!createdSessionId}
        onOpenChange={(nextOpen) => !nextOpen && setCreatedSessionId(null)}
        sessionId={createdSessionId}
        onDone={async () => {
          if (!createdSessionId) return;
          setCreatedSessionId(null);
          await navigate({
            to: '/session/$sessionId',
            params: { sessionId: createdSessionId },
          });
        }}
      />
      <BlockerDialog
        open={status === 'blocked'}
        onCancel={() => reset?.()}
        onProceed={() => proceed?.()}
      />
    </>
  );
}
