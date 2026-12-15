import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import z from 'zod';

import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { useAppForm } from '@/utils/form';
import { appName } from '@/utils/name';

export const Route = createFileRoute('/forgot-password')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    if (auth) {
      throw redirect({ to: '/dashboard' });
    }
  },
});
function RouteComponent() {
  const { t } = useLingui();
  const { trpc } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const {
    mutate: reset,
    isPending,
    isError,
  } = useMutation(trpc.user.resetPassword.mutationOptions());
  const form = useAppForm({
    defaultValues: {
      identifier: '',
      password: '',
    },
    validators: {
      onSubmit: z.object({
        identifier: z
          .string()
          .trim()
          .min(1, {
            error: () => t`Enter your email, username, or full name.`,
          }),
        password: z
          .string()
          .trim()
          .min(8, {
            error: () => t`Your new password needs at least 8 characters.`,
          }),
      }),
    },
    onSubmit: async ({ value }) => {
      if (isPending) return;
      reset(value, {
        onSuccess: () => {
          toast.success(t`Password updated. Sign in with your new password.`);
          navigate({ to: '/login' });
        },
      });
    },
  });
  return (
    <main className='mx-auto flex min-h-svh w-full max-w-[32rem] flex-col justify-center gap-3 px-4 py-3 min-[375px]:gap-4 sm:gap-5 sm:px-7 sm:py-6'>
      <header className='flex items-center justify-between gap-2'>
        <Link
          to='/'
          className='flex items-center gap-2.5 text-foreground hover:text-primary'>
          <img src='/favicon.svg' className='size-7 sm:size-9' alt='' />
          <span className='font-ornament text-xl tracking-tight min-[360px]:text-2xl sm:text-3xl'>
            {appName}
          </span>
        </Link>
        <div className='flex items-center gap-2'>
          <LanguageSwitcher />
          <ThemeSwitcher />
        </div>
      </header>
      <div className='pxl-panel'>
        <div
          aria-hidden
          className='relative grid h-20 place-items-center overflow-hidden border-b-2 border-[var(--pxl-edge)] bg-[#171537] min-[375px]:h-28 sm:h-32'>
          <img
            alt=''
            src='/token-horizon.png'
            data-pixel
            className='absolute inset-0 size-full object-cover object-[center_45%]'
          />
          <img
            alt=''
            src='/recovery-key.svg'
            className='relative w-24 drop-shadow-[0_3px_6px_#171537] min-[375px]:w-32'
          />
        </div>
        <div className='px-4 pt-5 pb-2 min-[375px]:px-6 min-[375px]:pt-6 sm:px-9 sm:pt-8 sm:pb-4'>
          <h1 className='text-2xl tracking-tight sm:text-3xl'>{t`Choose a new password`}</h1>
          <p className='mt-2 text-sm text-muted-foreground'>{t`Changing your password signs you out on all devices.`}</p>
          <form.Form
            form={form}
            submitDisabled={isPending}
            noValidate
            className='mt-5 grid gap-4 sm:mt-6 sm:gap-5 [&_input]:h-11 max-md:[&_input]:text-base [&_input+button]:size-11 [&_input[name=password]]:pr-12'>
            <form.AppField name='identifier'>
              {({ TextField }) => (
                <TextField
                  autoComplete='username'
                  autoCapitalize='none'
                  spellCheck={false}
                  placeholder='you@example.com'
                  label={t`Email, username, or full name`}
                />
              )}
            </form.AppField>
            <form.AppField name='password'>
              {({ PasswordField }) => (
                <PasswordField
                  autoComplete='new-password'
                  placeholder={t`8 characters or more`}
                  label={t`New password`}
                />
              )}
            </form.AppField>
            {isError && (
              <p
                role='alert'
                className='text-sm text-destructive'>{t`We couldn’t change your password. Check your account details and try again.`}</p>
            )}
            <form.SubmitButton
              className='mt-1 h-11 w-full text-base font-semibold'
              loading={isPending}
              disabled={isPending}>
              {t`Reset password`}
            </form.SubmitButton>
          </form.Form>
          <Link
            to='/login'
            className='mx-auto mt-2 flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-primary underline-offset-4 hover:underline'>
            <ArrowLeft className='size-4' />
            {t`Back to login`}
          </Link>
        </div>
      </div>
    </main>
  );
}
