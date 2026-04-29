import { Trans, useLingui } from '@lingui/react/macro';

import { Button } from '@/components/ui/button';
import {
  getDefaultMapValues,
  mapUpsertSchema,
} from '@/db/schemas/map/validation';
import { useAppForm } from '@/utils/form';
import { getOptimalChunkSize } from '@/utils/tile-data';

export function NewMapShell() {
  const { t } = useLingui();
  // TODO: It should accept size: 'L', 'M', 'S' and set width, height and chunk size based on that. The custom vlaues are overwhelming for new users and the optimal chunk size can be calculated based on width and height.
  const form = useAppForm({
    defaultValues: getDefaultMapValues(),
    validators: {
      onSubmit: mapUpsertSchema,
    },
    onSubmit: (_values) => {},
  });

  return (
    <div className='relative z-10 flex size-full items-center justify-center p-6'>
      <div className='w-full max-w-md rounded-lg border border-zinc-800 bg-zinc-950/80 p-6 shadow-[0_0_80px_rgba(34,197,94,0.12)]'>
        <div className='space-y-2'>
          <p className='font-semibold text-emerald-400 text-xs uppercase tracking-[0.24em]'>
            <Trans>New map</Trans>
          </p>
          <h1 className='font-semibold text-2xl tracking-tight'>
            <Trans>Set up a new map</Trans>
          </h1>
          <p className='text-sm text-zinc-500 leading-6'>
            <Trans>
              Creation is not wired to a save mutation yet. This page keeps the
              editor ready without inventing map data.
            </Trans>
          </p>
        </div>

        <form className='mt-6 grid gap-4'>
          <form.AppForm>
            <form.AppField name='name'>
              {({ TextField }) => (
                <TextField placeholder={t`Name`} label={t`Name`} />
              )}
            </form.AppField>
            <div className='grid grid-cols-3 gap-3'>
              <form.AppField name='width'>
                {({ NumberField }) => (
                  <NumberField placeholder={t`12, 24...`} label={t`Width`} />
                )}
              </form.AppField>
              <form.AppField name='height'>
                {({ NumberField }) => (
                  <NumberField placeholder={t`12, 24...`} label={t`Height`} />
                )}
              </form.AppField>
              <form.AppField name='chunkSize'>
                {({ NumberField }) => <NumberField label={t`Chunk size`} />}
              </form.AppField>
            </div>
            <form.Subscribe>
              {({ values }) => {
                const suggestedChunkSize = getOptimalChunkSize({
                  width: values.width,
                  height: values.height,
                });
                if (!suggestedChunkSize) return null;
                if (values.chunkSize === suggestedChunkSize) return null;

                return (
                  <div className='flex rounded-md bg-emerald-600/10 p-3 text-emerald-400 text-sm'>
                    <Trans>
                      <p>
                        Based on the width and height, a chunk size of{' '}
                        <strong>{suggestedChunkSize} </strong>
                        is recommended for optimal performance.
                      </p>
                    </Trans>
                    <Button
                      variant='secondary'
                      size='sm'
                      onClick={() =>
                        form.setFieldValue('chunkSize', suggestedChunkSize)
                      }>
                      <Trans>Apply</Trans>
                    </Button>
                  </div>
                );
              }}
            </form.Subscribe>
            <form.SubmitButton className='mt-2 bg-emerald-600 text-emerald-950'>
              <Trans>Create map</Trans>
            </form.SubmitButton>
          </form.AppForm>
        </form>
      </div>
    </div>
  );
}
