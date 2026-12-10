import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { toast } from 'sonner';
import z from 'zod';

import { authClient } from '@/auth-client';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';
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
  const { mutate: login } = useMutation({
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
      toast.success(t`Successfully signed in! Redirecting...`);
      navigate({
        reloadDocument: true,
        search: mapBrowsingSearchDefaults,
        to: '/dashboard',
      });
    },
    onError: (error) => {
      toast.error(getAuthClientErrorMessage(error.message));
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
            error: () =>
              t`The email or username is required in order to sign in`,
          }),
        password: z.string().trim().min(8),
      }),
    },
    onSubmit: async ({ value }) => {
      login(value);
    },
  });
  return (
    <div className='flex min-h-svh items-center justify-center px-6 py-20'>
      <div className='absolute top-4 right-4 flex items-center gap-2'>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <div className='w-full max-w-md'>
        <div className='mb-8 text-center'>
          <h1 className='mb-2 font-ornament text-4xl text-balance sm:text-5xl'>
            {t`Welcome to TTRPG map editor`}
          </h1>
        </div>

        <div className='pxl-scroll'>
          <div className='space-y-6'>
            <div className='space-y-2 text-center'>
              <h2 className='text-3xl'>{t`Sign in to your account`}</h2>
              <p className='text-sm text-muted-foreground'>
                {t`Choose your preferred sign-in method`}
              </p>
            </div>
            <form.Form form={form} className='flex flex-col gap-6'>
              <form.AppField name='credential'>
                {(field) => (
                  <field.TextField
                    placeholder='you@example.com or your-username'
                    label={t`Email or Username`}
                  />
                )}
              </form.AppField>
              <form.AppField name='password'>
                {(field) => (
                  <field.PasswordField
                    placeholder='********'
                    label={t`Password`}
                  />
                )}
              </form.AppField>

              <form.SubmitButton className='mt-4 w-full'>
                {t`Sign In`}
              </form.SubmitButton>
            </form.Form>
            <p className='text-center text-sm text-muted-foreground'>
              {t`Don't have an account?`}{' '}
              <Link
                to='/sign-up'
                className='font-medium text-foreground underline underline-offset-4'>
                {t`Sign up`}
              </Link>
            </p>
            <p className='text-center text-sm text-muted-foreground'>
              <Link
                to='/forgot-password'
                className='font-medium text-foreground underline underline-offset-4'>
                {t`Forgot your password?`}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
