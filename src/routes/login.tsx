import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { toast } from 'sonner';
import z from 'zod';

import { authClient } from '@/auth-client';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { Button } from '@/components/ui/button';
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
  const navigate = Route.useNavigate();

  const { mutate: login } = useMutation({
    mutationFn: async (values: { credential: string; password: string }) => {
      if (!values.credential.trim() && values.credential.includes('@')) {
        const { error } = await authClient.signIn.email({
          email: values.credential,
          password: values.password,
        });
        if (error) throw new Error(error.code);
      }
      const { error } = await authClient.signIn.username({
        username: values.credential,
        password: values.password,
      });
      if (error) throw new Error(error.code);
    },
    onSuccess: () => {
      toast.success(<Trans>Successfully signed in! Redirecting...</Trans>);
      navigate({ to: '/dashboard' });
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
        credential: z.string().min(1, {
          message: 'The email or username is required in order to sign in',
        }),
        password: z.string().min(8),
      }),
    },
    onSubmit: async ({ value }) => {
      login(value);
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
          <h1 className='mb-2 text-balance font-bold text-3xl'>
            <Trans>Welcome to TTRPG map editor</Trans>
          </h1>
        </div>

        <div className='rounded-2xl border border-border bg-card p-8 shadow-lg'>
          <div className='space-y-6'>
            <div className='space-y-2 text-center'>
              <h2 className='font-semibold text-xl'>
                <Trans>Sign in to your account</Trans>
              </h2>
              <p className='text-muted-foreground text-sm'>
                <Trans>Choose your preferred sign-in method</Trans>
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                form.handleSubmit();
              }}
              className='flex flex-col'>
              <form.AppForm>
                <form.AppField name='credential'>
                  {(field) => (
                    <field.TextField
                      placeholder='you@example.com or your-username'
                      label={<Trans>Credential (Email or Username)</Trans>}
                    />
                  )}
                </form.AppField>
                <form.AppField name='password'>
                  {(field) => (
                    <field.PasswordField
                      placeholder='********'
                      label={<Trans>Password</Trans>}
                    />
                  )}
                </form.AppField>
                <Button
                  type='button'
                  variant='link'
                  onClick={() => {
                    if (
                      !form.state.values.credential.trim() ||
                      form.state.values.credential.includes('@')
                    ) {
                      toast.error(
                        <Trans>
                          Please enter your email first to start the password
                          reset procedure
                        </Trans>
                      );
                      return;
                    }

                    navigate({
                      to: '/forgot-password',
                      search: {
                        email: form.state.values.credential,
                      },
                    });
                  }}
                  className='self-end p-0 text-sm underline-offset-4 hover:underline'>
                  <Trans>Forgot your password?</Trans>
                </Button>
                <form.SubmitButton className='mt-4 w-full'>
                  <Trans>Sign In</Trans>
                </form.SubmitButton>
              </form.AppForm>
            </form>
          </div>
        </div>

        <div className='mt-8 text-center'>
          <p className='text-muted-foreground text-sm'>
            <Trans>Need help? Contact your administrator.</Trans>
          </p>
        </div>
      </div>
    </div>
  );
}
