import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { toast } from 'sonner';
import z from 'zod';

import { authClient } from '@/auth-client';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { usernameSchema } from '@/db/schemas/auth/validation';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';
import { appName } from '@/utils/name';
import { mapBrowsingSearchDefaults } from '@/utils/schemas/browsing';

export const Route = createFileRoute('/sign-up')({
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
  const { mutate: signUp, isPending } = useMutation({
    mutationFn: async (values: {
      name: string;
      username: string;
      email: string;
      password: string;
    }) => {
      const { data, error } = await authClient.signUp.email({
        name: values.name.trim(),
        username: values.username.trim(),
        email: values.email.trim(),
        password: values.password,
        callbackURL: '/login',
      });
      if (error) throw new Error(error.code);
      return data.user.emailVerified;
    },
    onSuccess: (emailVerified) => {
      toast.success(
        emailVerified
          ? t`Your account is ready. You can log in now.`
          : t`Check your email to finish setting up your account.`
      );
      navigate({
        reloadDocument: true,
        to: '/login',
      });
    },
    onError: (error) => {
      toast.error(getAuthClientErrorMessage(error.message));
    },
  });
  const form = useAppForm({
    defaultValues: {
      name: '',
      username: '',
      email: '',
      password: '',
    },
    validators: {
      onSubmit: z.object({
        name: z
          .string()
          .trim()
          .min(1, { error: () => t`Enter your name.` }),
        username: usernameSchema,
        email: z
          .string()
          .trim()
          .pipe(
            z.email({ error: () => t`Check your email address and try again.` })
          ),
        password: z.string().min(8, {
          error: () => t`Use at least 8 characters for your password.`,
        }),
      }),
    },
    onSubmit: async ({ value }) => {
      signUp(value);
    },
  });
  return (
    <main className='mx-auto flex min-h-svh w-full max-w-[62rem] flex-col justify-center gap-3 px-4 py-3 min-[375px]:gap-4 sm:gap-5 sm:px-7 sm:py-6'>
      <header className='mx-auto flex w-full max-w-md items-center justify-between gap-2 md:max-w-none'>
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
      <div className='pxl-panel mx-auto grid w-full max-w-md bg-card md:max-w-none md:grid-cols-[minmax(0,1fr)_minmax(24rem,52%)]'>
        <div className='relative h-20 border-b-2 border-[var(--pxl-edge)] bg-[#202553] min-[375px]:h-28 md:h-auto md:border-r-2 md:border-b-0'>
          <img
            src='/signup-journey.png'
            data-pixel
            alt=''
            className='absolute inset-0 size-full object-cover object-[center_26%] md:object-center'
          />
        </div>
        <div className='min-w-0 px-4 py-5 min-[375px]:px-6 sm:p-8 lg:px-11 lg:py-9'>
          <h1 className='text-2xl tracking-tight sm:text-3xl'>{t`Create your account`}</h1>
          <p className='mt-2 text-sm text-muted-foreground'>
            {t`Already have an account?`}{' '}
            <Link
              to='/login'
              className='font-semibold text-primary underline underline-offset-4'>{t`Log in`}</Link>
          </p>
          <form.Form
            form={form}
            submitDisabled={isPending}
            noValidate
            className='mt-5 grid gap-3 min-[375px]:mt-6 min-[375px]:gap-4 [&_input]:h-11 max-md:[&_input]:text-base [&_input+button]:size-11 [&_input[name=password]]:pr-12'>
            <form.AppField name='name'>
              {({ TextField }) => (
                <TextField
                  autoComplete='name'
                  placeholder={t`Your name`}
                  label={t`Name`}
                />
              )}
            </form.AppField>
            <form.AppField name='username'>
              {({ TextField }) => (
                <TextField
                  autoComplete='username'
                  autoCapitalize='none'
                  spellCheck={false}
                  placeholder={t`3–30 characters`}
                  label={t`Username`}
                />
              )}
            </form.AppField>
            <form.AppField name='email'>
              {({ TextField }) => (
                <TextField
                  type='email'
                  autoComplete='email'
                  autoCapitalize='none'
                  spellCheck={false}
                  placeholder='you@example.com'
                  label={t`Email`}
                />
              )}
            </form.AppField>
            <form.AppField name='password'>
              {({ PasswordField }) => (
                <PasswordField
                  autoComplete='new-password'
                  placeholder={t`At least 8 characters`}
                  label={t`Password`}
                />
              )}
            </form.AppField>
            <form.SubmitButton
              loading={isPending}
              disabled={isPending}
              className='mt-2 h-11 w-full text-base font-semibold'>
              {t`Create account`}
            </form.SubmitButton>
          </form.Form>
        </div>
      </div>
    </main>
  );
}
