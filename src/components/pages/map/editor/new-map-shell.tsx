import { t } from '@lingui/core/macro';
import { useMutation } from '@tanstack/react-query';
import {
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import {
  getDefaultMapValues,
  mapInsertSchema,
} from '@/db/schemas/map/validation';
import { useAppForm } from '@/utils/form';

export function NewMapShell() {
  const navigate = useNavigate();
  const { trpc, queryClient } = useRouteContext({
    from: '/_protected',
  });
  const form = useAppForm({
    defaultValues: getDefaultMapValues(),
    validators: {
      onSubmit: mapInsertSchema,
    },
    onSubmit: async ({ value }) => {
      try {
        await insert(value);
      } catch (error) {
        if (Error.isError(error)) {
          toast.error(t`Error during action`, {
            description: error.message,
          });
        }
      }
    },
  });
  const { mutateAsync: insert } = useMutation(
    trpc.map.insert.mutationOptions({
      onSuccess: async (data) => {
        // Reset before navigating so the blocker below does not intercept it.
        form.reset();
        await queryClient.invalidateQueries({
          queryKey: trpc.map.getMapById.queryKey(),
        });
        await navigate({
          to: '/map/$id',
          params: {
            id: data,
          },
        });
      },
    })
  );
  const { proceed, reset, status } = useBlocker({
    shouldBlockFn: () => form.state.isDirty,
    enableBeforeUnload: () => form.state.isDirty,
    withResolver: true,
  });
  return (
    <div className='relative z-10 flex size-full min-h-0 flex-col items-center overflow-y-auto px-4 pt-20 pb-24'>
      <div className='pxl-scroll my-auto w-full max-w-md shrink-0'>
        <div className='space-y-2'>
          <p className='text-sm font-semibold text-primary'>{t`New map`}</p>
          <h1 className='text-4xl tracking-tight'>{t`Set up a new map`}</h1>
          <p className='text-sm leading-6 text-muted-foreground'>
            {t`Start with a 16×16 grid. Your map grows as you add content.`}
          </p>
        </div>

        <form.Form form={form} className='mt-6 grid gap-4'>
          <form.AppField name='name'>
            {({ TextField }) => (
              <TextField placeholder={t`Name`} label={t`Name`} />
            )}
          </form.AppField>
          <form.AppField name='public'>
            {({ CheckboxField, state }) => (
              <CheckboxField
                label={state.value ? t`Public` : t`Private ( Share later )`}
              />
            )}
          </form.AppField>
          <form.SubmitButton className='mt-2 bg-primary text-primary-foreground'>
            {t`Create map`}
          </form.SubmitButton>
        </form.Form>
        <BlockerDialog
          open={status === 'blocked'}
          onCancel={() => reset?.()}
          onProceed={() => proceed?.()}
        />
      </div>
    </div>
  );
}
