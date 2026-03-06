import { useLingui } from '@lingui/react/macro';
import { toast } from 'sonner';
import z from 'zod';

import { authClient } from '@/auth-client';
import { CardDescription } from '@/components/ui/card';
import { useAppForm } from '@/utils/form';

export default function SendVerificationEmail({
  email,
  nextStep,
}: {
  email: string | undefined;
  nextStep: (email: string) => void;
}) {
  const { t } = useLingui();

  const form = useAppForm({
    defaultValues: {
      email,
    },
    validators: {
      onSubmit: z.object({
        email: z.email(),
      }),
    },
    onSubmit: async ({ value }) => {
      if (!value.email) {
        return;
      }
      await authClient.forgetPassword.emailOtp(
        {
          email: value.email,
        },
        {
          onSuccess: () => {
            if (!value.email) {
              return;
            }
            toast.success(t`Verification email sent!`);
            nextStep(value.email);
          },
          onError: ({ error }) => {
            toast.error(t`Couldn't send verification email!`, {
              description: error.message,
            });
          },
        }
      );
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}>
      <CardDescription className='mb-4 text-center'>{t`Enter your email address and we'll send you a verification code to reset your password.`}</CardDescription>
      <form.AppForm>
        <div className='grid gap-4'>
          <form.AppField name='email'>
            {(field) => (
              <field.TextField
                label={t`Email Address`}
                placeholder='info@example.com'
              />
            )}
          </form.AppField>
          <form.SubmitButton type='submit' className='w-full'>
            {t`Forgot Password`}
          </form.SubmitButton>
        </div>
      </form.AppForm>
    </form>
  );
}
