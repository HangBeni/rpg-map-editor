import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import {
  createFileRoute,
  Link,
  redirect,
} from '@tanstack/react-router';
import { toast } from 'sonner';
import z from 'zod';

import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';
import { useAppForm } from '@/utils/form';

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
  const { mutate: reset, isPending } = useMutation(
    trpc.user.resetPassword.mutationOptions()
  );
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
            error: () =>
              t`Enter your username, full name, or email to find your account`,
          }),
        password: z
          .string()
          .trim()
          .min(8, {
            error: () => t`The new password must be at least 8 characters`,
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
        onError: (error) => {
          toast.error(t`Could not reset password`, {
            description: error.message,
          });
        },
      });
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
            {t`Reset your password`}
          </h1>
        </div>

        <div className='pxl-scroll'>
          <div className='space-y-6'>
            <div className='space-y-2 text-center'>
              <h2 className='text-3xl'>{t`Choose a new password`}</h2>
              <p className='text-sm text-muted-foreground'>
                {t`Find your account with your username, full name, or email, then set a new password. Your existing sessions will be signed out.`}
              </p>
            </div>
            <form.Form form={form} className='flex flex-col gap-6'>
              <form.AppField name='identifier'>
                {(field) => (
                  <field.TextField
                    placeholder='Your name, username, or email'
                    label={t`Username, full name, or email`}
                  />
                )}
              </form.AppField>
              <form.AppField name='password'>
                {(field) => (
                  <field.PasswordField
                    placeholder='********'
                    label={t`New password`}
                  />
                )}
              </form.AppField>

              <form.SubmitButton className='mt-4 w-full' disabled={isPending}>
                {t`Reset password`}
              </form.SubmitButton>
            </form.Form>
            <p className='text-center text-sm text-muted-foreground'>
              {t`Remembered it after all?`}{' '}
              <Link
                to='/login'
                className='font-medium text-foreground underline underline-offset-4'>
                {t`Sign in`}
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
