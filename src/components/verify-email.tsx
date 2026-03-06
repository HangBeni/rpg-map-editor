import { useLingui } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { useState } from 'react';
import { toast } from 'sonner';

import { authClient } from '@/auth-client';
import { Button } from '@/components/ui/button';

import { InputOTP, InputOTPGroup, InputOTPSlot } from './ui/input-otp';

export default function VerifyEmail({
  nextStep,
}: {
  nextStep: (email: string | undefined, otp: string) => void;
}) {
  const { email } = useSearch({
    from: '/forgot-password',
  });
  const { t } = useLingui();
  const [otp, setOtp] = useState('');
  const { mutate: checkOtpMutation } = useMutation({
    mutationFn: async () => {
      if (!email) {
        return;
      }
      const res = await authClient.emailOtp.checkVerificationOtp({
        type: 'forget-password',
        otp,
        email,
      });
      if (res.error) {
        throw new Error(res.error.message);
      }
      return res.data;
    },
    onSuccess: () => {
      nextStep(email, otp);
    },
    onError: (e) => {
      toast.error(t`Couldn't verify code!`, {
        description: e.message,
      });
    },
  });
  return (
    <div className='flex flex-col items-center gap-4'>
      <InputOTP
        onComplete={() => checkOtpMutation()}
        value={otp}
        onChange={setOtp}
        maxLength={6}
        pattern={REGEXP_ONLY_DIGITS}>
        <InputOTPGroup className='mx-auto'>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <Button
        type='button'
        onClick={() => checkOtpMutation()}>{t`Verify Code`}</Button>
      <div className='flex flex-col'>
        <p>{t`Didn't receive the code?`}</p>
        <Button
          type='button'
          variant='link'
          onClick={async () => {
            if (!email) {
              return;
            }
            await authClient.emailOtp.sendVerificationOtp(
              {
                type: 'forget-password',
                email,
              },
              {
                onSuccess: () => {
                  toast.success(t`Verification email sent!`);
                },
                onError: ({ error }) => {
                  toast.error(t`Couldn't send verification email!`, {
                    description: error.message,
                  });
                },
              }
            );
          }}>
          {t`Resend Code`}
        </Button>
      </div>
    </div>
  );
}
