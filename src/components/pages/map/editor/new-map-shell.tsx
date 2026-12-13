import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import {
  Link,
  useBlocker,
  useNavigate,
  useRouteContext,
} from '@tanstack/react-router';
import { ArrowLeft, Globe, LockKeyhole, Plus } from 'lucide-react';
import { toast } from 'sonner';

import BlockerDialog from '@/components/blocker-dialog';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import {
  getDefaultMapValues,
  mapInsertSchema,
} from '@/db/schemas/map/validation';
import { useAppForm } from '@/utils/form';

export function NewMapShell() {
  const { t } = useLingui();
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
    <div className='map-setup fixed inset-0 z-50 flex flex-col overflow-y-auto bg-workspace text-foreground'>
      <header className='flex shrink-0 items-center gap-2 px-4 py-3 sm:px-7'>
        <Link
          to='/dashboard'
          className='mr-auto flex min-h-11 items-center gap-2 text-sm font-semibold hover:text-primary'>
          <ArrowLeft className='size-4' />
          {t`Back to dashboard`}
        </Link>
        <ThemeSwitcher />
        <LanguageSwitcher />
      </header>
      <div className='flex flex-1 items-center justify-center px-4 pt-3 pb-10 sm:px-8 sm:pb-20'>
        <div className='pxl-panel grid w-full max-w-md overflow-hidden bg-card md:max-w-4xl md:grid-cols-[45%_1fr]'>
          <div className='relative h-32 border-b-2 border-(--pxl-edge) md:h-auto md:border-r-2 md:border-b-0'>
            <img
              className='absolute size-full object-cover [image-rendering:pixelated]'
              src='/map-desk.png'
              alt=''
            />
          </div>
          <div className='my-auto px-5 py-6 sm:p-9 lg:p-12'>
            <h1 className='font-ornament text-3xl sm:text-4xl'>{t`New map`}</h1>
            <p className='mt-2 text-sm leading-6 text-muted-foreground'>
              {t`Start with a 16×16 grid. Your map grows as you add content.`}
            </p>
            <form.Form form={form} className='mt-6 grid gap-5'>
              <form.AppField name='name'>
                {({ TextField }) => (
                  <TextField placeholder={t`Map name`} label={t`Name`} />
                )}
              </form.AppField>
              <form.AppField name='public'>
                {({ name, state, handleChange }) => (
                  <fieldset>
                    <legend className='text-sm font-semibold'>{t`Visibility`}</legend>
                    <div className='mt-2 grid grid-cols-2 gap-2'>
                      {[false, true].map((isPublic) => (
                        <label
                          key={String(isPublic)}
                          className='cursor-pointer'>
                          <input
                            type='radio'
                            name={name}
                            value={String(isPublic)}
                            className='peer sr-only'
                            checked={state.value === isPublic}
                            onChange={() => handleChange(isPublic)}
                          />
                          <span className='flex min-h-11 items-center justify-center gap-2 border-2 border-input bg-background text-sm font-semibold text-muted-foreground peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:text-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring hover:border-primary/70'>
                            {isPublic ? (
                              <Globe className='size-4' />
                            ) : (
                              <LockKeyhole className='size-4' />
                            )}
                            {isPublic ? t`Public` : t`Private`}
                          </span>
                        </label>
                      ))}
                    </div>
                    <p
                      className='mt-2 text-sm text-muted-foreground'
                      aria-live='polite'>
                      {state.value
                        ? t`Anyone signed in can find this map.`
                        : t`Only you and people you invite can see this map.`}
                    </p>
                  </fieldset>
                )}
              </form.AppField>
              <form.SubmitButton className='mt-1 min-h-11 bg-primary text-primary-foreground'>
                <Plus className='size-4' />
                {t`Create map`}
              </form.SubmitButton>
            </form.Form>
          </div>
        </div>
      </div>
      <BlockerDialog
        open={status === 'blocked'}
        onCancel={() => reset?.()}
        onProceed={() => proceed?.()}
      />
    </div>
  );
}
