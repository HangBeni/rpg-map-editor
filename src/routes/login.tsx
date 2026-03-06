import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { toast } from 'sonner';
import z from 'zod';

import { authClient } from '@/auth-client';
import { LanguageSwitcher } from '@/components/language-switcher';
import { useTheme } from '@/components/theme-provider';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Button } from '@/components/ui/button';
import { createSSOUrl } from '@/utils';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';
import { useAppForm } from '@/utils/form';

export const Route = createFileRoute('/login')({
  component: RouteComponent,
  beforeLoad: ({ context: { auth } }) => {
    if (auth) {
      throw redirect({ to: '/dashboard' });
    }
  },
});

function RouteComponent() {
  const { t, i18n } = useLingui();
  const { theme } = useTheme();
  const navigate = Route.useNavigate();

  const { mutate: loginWithSSO } = useMutation({
    mutationFn: async () => {
      const { data, error } = await authClient.signIn.sso({
        providerId: 'microsoft',
        callbackURL: '/dashboard',
      });
      if (error) throw new Error(error.code);
      if (!data?.redirect || !data.url) throw new Error('Invalid SSO response');
      window.location.href = createSSOUrl(
        data.url,
        i18n.locale ?? 'en',
        theme ?? 'system'
      );
    },
    onError: (error) => {
      toast.error(getAuthClientErrorMessage(error.message));
    },
  });

  const { mutate: loginWithEmail } = useMutation({
    mutationFn: async (values: { email: string; password: string }) => {
      const { error } = await authClient.signIn.email({
        ...values,
        callbackURL: '/dashboard',
      });
      if (error) throw new Error(error.code);
    },
    onError: (error) => {
      toast.error(getAuthClientErrorMessage(error.message));
    },
  });

  const form = useAppForm({
    defaultValues: {
      email: '',
      password: '',
    },
    validators: {
      onSubmit: z.object({
        email: z.email(),
        password: z.string().min(8),
      }),
    },
    onSubmit: async ({ value }) => {
      loginWithEmail(value);
    },
  });

  return (
    <div className='flex min-h-screen items-center justify-center bg-linear-to-br from-background via-background to-muted/20 p-4'>
      <div className='absolute top-4 right-4 flex items-center gap-2'>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <div className='w-full max-w-md'>
        <div className='mb-8 text-center'>
          <h1 className='mb-2 text-balance font-bold text-3xl'>{t`Welcome to JUST SAP IT! Start`}</h1>
          <p className='text-pretty text-muted-foreground'>{t`New apps made simple`}</p>
        </div>

        <div className='rounded-2xl border border-border bg-card p-8 shadow-lg'>
          <div className='space-y-6'>
            <div className='space-y-2 text-center'>
              <h2 className='font-semibold text-xl'>{t`Sign in to your account`}</h2>
              <p className='text-muted-foreground text-sm'>{t`Choose your preferred sign-in method`}</p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                form.handleSubmit();
              }}
              className='flex flex-col'>
              <form.AppForm>
                <form.AppField name='email'>
                  {(field) => (
                    <field.TextField
                      placeholder={t`you@example.com`}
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
                <Button
                  type='button'
                  variant='link'
                  onClick={() => {
                    navigate({
                      to: '/forgot-password',
                      search: {
                        email: form.state.values.email,
                      },
                    });
                  }}
                  className='self-end p-0 text-sm underline-offset-4 hover:underline'>
                  {t`Forgot your password?`}
                </Button>
                <form.SubmitButton className='mt-4 w-full'>{t`Sign In`}</form.SubmitButton>
              </form.AppForm>
            </form>

            <div className='relative'>
              <div className='absolute inset-0 flex items-center'>
                <div className='w-full border-border border-t' />
              </div>
              <div className='relative flex justify-center text-sm'>
                <span className='bg-card px-4 font-medium text-muted-foreground uppercase'>{t`or`}</span>
              </div>
            </div>

            <Button
              variant='outline'
              onClick={() => loginWithSSO()}
              className='h-12 w-full font-medium text-base'
              size='lg'>
              {t`Sign in with SSO`}
            </Button>
          </div>
        </div>

        <div className='mt-8 text-center'>
          <p className='text-muted-foreground text-sm'>{t`Need help? Contact your administrator.`}</p>
        </div>
      </div>
    </div>
  );
}
