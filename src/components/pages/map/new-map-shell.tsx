import { t } from '@lingui/core/macro';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import { toast } from 'sonner';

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
  const { mutateAsync: insert } = useMutation(
    trpc.map.insert.mutationOptions({
      onSuccess: async (data) => {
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
  return (
    <div className='relative z-10 flex size-full items-center justify-center p-6'>
      <div className='w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-950/80 p-6 shadow-[0_0_80px_rgba(34,197,94,0.12)]'>
        <div className='space-y-2'>
          <p className='text-xs font-semibold tracking-[0.24em] text-emerald-400 uppercase'>
            {t`New map`}
          </p>
          <h1 className='text-2xl font-semibold tracking-tight'>
            {t`Set up a new map`}
          </h1>
          <p className='text-sm leading-6 text-zinc-500'>
            {t`Start with a 16×16 grid. Your map grows as you add content.`}
          </p>
        </div>

        <form
          className='mt-6 grid gap-4'
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            form.handleSubmit();
          }}>
          <form.AppForm>
            <form.AppField name='name'>
              {({ TextField }) => (
                <TextField placeholder={t`Name`} label={t`Name`} />
              )}
            </form.AppField>
            <form.AppField name='public'>
              {({ CheckboxField, state }) => (
                <CheckboxField
                  label={
                    state.value ? t`Public` : t`Private ( Share with anybody)`
                  }
                />
              )}
            </form.AppField>
            <form.SubmitButton className='mt-2 bg-emerald-600 text-emerald-950'>
              {t`Create map`}
            </form.SubmitButton>
          </form.AppForm>
        </form>
      </div>
    </div>
  );
}
