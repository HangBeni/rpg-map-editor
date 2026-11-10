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
  const { mutate: signUp } = useMutation({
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
          ? t`Account created! Redirecting...`
          : t`Account created! Check your email before signing in.`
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
          .min(1, {
            error: () => t`Name is required`,
          }),
        username: z
          .string()
          .trim()
          .min(3)
          .max(30)
          .regex(/^[a-zA-Z0-9_.]+$/),
        email: z.string().trim().min(1).email(),
        password: z.string().min(8),
      }),
    },
    onSubmit: async ({ value }) => {
      signUp(value);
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
              <h2 className='text-3xl'>{t`Create your account`}</h2>
              <p className='text-sm text-muted-foreground'>
                {t`Sign up to start building your maps`}
              </p>
            </div>
            <form.Form form={form} className='flex flex-col gap-6'>
              <form.AppField name='name'>
                {(field) => (
                  <field.TextField placeholder='Your name' label={t`Name`} />
                )}
              </form.AppField>
              <form.AppField name='username'>
                {(field) => (
                  <field.TextField
                    placeholder='your_username'
                    label={t`Username`}
                  />
                )}
              </form.AppField>
              <form.AppField name='email'>
                {(field) => (
                  <field.TextField
                    placeholder='you@example.com'
                    label={t`Email`}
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
                {t`Sign Up`}
              </form.SubmitButton>
            </form.Form>
            <p className='text-center text-sm text-muted-foreground'>
              {t`Already have an account?`}{' '}
              <Link
                to='/login'
                className='font-medium text-foreground underline underline-offset-4'>
                {t`Log in`}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
