import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import z from 'zod';

import { authClient } from '@/auth-client';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';
import { appName } from '@/utils/name';
import { mapBrowsingSearchDefaults } from '@/utils/schemas/browsing';

export const Route = createFileRoute('/login')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    // Allow anonymous guests through so they can upgrade to a full account;
    // only redirect already-signed-in real users to the dashboard.
    if (auth && !auth.user.isAnonymous) {
      throw redirect({
        search: mapBrowsingSearchDefaults,
        to: '/dashboard',
      });
    }
  },
});
function RouteComponent() {
  const { t } = useLingui();
  const navigate = Route.useNavigate();
  const login = useMutation({
    mutationFn: async (values: { credential: string; password: string }) => {
      const credential = values.credential.trim();
      if (credential.includes('@')) {
        const { error } = await authClient.signIn.email({
          email: credential,
          password: values.password,
        });
        if (error) throw new Error(error.code);
        return;
      }
      const { error } = await authClient.signIn.username({
        username: credential,
        password: values.password,
      });
      if (error) throw new Error(error.code);
    },
    onSuccess: () => {
      navigate({
        reloadDocument: true,
        search: mapBrowsingSearchDefaults,
        to: '/dashboard',
      });
    },
  });
  const form = useAppForm({
    defaultValues: {
      credential: '',
      password: '',
    },
    validators: {
      onSubmit: z.object({
        credential: z
          .string()
          .trim()
          .min(1, {
            error: () => t`Enter your email or username.`,
          }),
        password: z
          .string()
          .min(1, { error: () => t`Enter your password.` })
          .min(8, {
            error: () => t`Use at least 8 characters for your password.`,
          }),
      }),
    },
    onSubmit: async ({ value }) => {
      login.mutate(value);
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
        <img
          alt=''
          src='/session-camp.png'
          data-pixel
          className='h-24 w-full border-b-2 border-[var(--pxl-edge)] object-cover object-[center_55%] min-[375px]:h-32 sm:h-40'
        />
        <div className='px-4 pt-5 pb-2 min-[375px]:px-6 min-[375px]:pt-6 sm:px-9 sm:pt-8 sm:pb-4'>
          <h1 className='text-2xl tracking-tight sm:text-3xl'>{t`Welcome back`}</h1>
          <form.Form
            form={form}
            noValidate
            submitDisabled={login.isPending}
            onInput={() => {
              if (login.isError) login.reset();
            }}
            className='mt-5 grid gap-4 sm:mt-6 sm:gap-5 [&_input]:h-11 max-md:[&_input]:text-base [&_input+button]:size-11 [&_input[name=password]]:pr-12'>
            <form.AppField name='credential'>
              {({ TextField }) => (
                <TextField
                  autoComplete='username'
                  autoCapitalize='none'
                  spellCheck={false}
                  placeholder={t`you@example.com or NightOwl`}
                  label={t`Email or username`}
                />
              )}
            </form.AppField>
            <div className='relative'>
              <form.AppField name='password'>
                {({ PasswordField }) => (
                  <PasswordField
                    autoComplete='current-password'
                    label={t`Password`}
                  />
                )}
              </form.AppField>
              <Link
                to='/forgot-password'
                className='absolute -top-2 right-0 py-2 text-sm leading-none font-semibold text-primary underline-offset-4 hover:underline'>{t`Forgot your password?`}</Link>
            </div>
            {login.error && (
              <p role='alert' className='text-sm text-destructive'>
                {getAuthClientErrorMessage(login.error.message)}
              </p>
            )}
            <form.SubmitButton
              loading={login.isPending}
              disabled={login.isPending}
              className='mt-1 h-11 w-full text-base font-semibold'>{t`Log in`}</form.SubmitButton>
          </form.Form>
          <p className='mt-2 text-center text-sm text-muted-foreground'>
            {t`Don't have an account?`}{' '}
            <Link
              to='/sign-up'
              className='inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4'>{t`Sign up`}</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
