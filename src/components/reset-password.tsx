import { useLingui } from '@lingui/react/macro';
import { useSearch } from '@tanstack/react-router';
import z from 'zod';

import { authClient } from '@/auth-client';
import { useAppForm } from '@/utils/form';

export default function ResetPassword({
  onSuccess,
}: {
  onSuccess: () => void;
}) {
  const { email, otp } = useSearch({
    from: '/forgot-password',
  });
  const { t } = useLingui();

  const form = useAppForm({
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
    validators: {
      onSubmit: z.object({
        password: z.string().min(8),
        confirmPassword: z.string().min(8),
      }),
    },
    onSubmit: async ({ value }) => {
      if (!email || !otp || value.password !== value.confirmPassword) return;
      await authClient.emailOtp.resetPassword(
        {
          email,
          otp,
          password: value.password,
        },
        {
          onSuccess,
        }
      );
    },
  });

  return (
    <div className='flex flex-col items-center gap-4'>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}>
        <form.AppForm>
          <div className='grid gap-4'>
            <form.AppField name='password'>
              {(field) => <field.PasswordField label={t`New Password`} />}
            </form.AppField>
            <form.AppField name='confirmPassword'>
              {(field) => (
                <field.PasswordField label={t`Confirm New Password`} />
              )}
            </form.AppField>
            <form.SubmitButton type='submit' className='w-full'>
              {t`Change Password`}
            </form.SubmitButton>
          </div>
        </form.AppForm>
      </form>
    </div>
  );
}
