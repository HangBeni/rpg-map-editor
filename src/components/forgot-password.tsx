import { useLingui } from '@lingui/react/macro';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { LucideMoveLeft } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { defineStepper } from '@/components/ui/stepper';

import ResetPassword from './reset-password';
import SendVerificationEmail from './send-verification-email';
import { Button } from './ui/button';
import VerifyEmail from './verify-email';

const { useStepper } = defineStepper(
  {
    id: 'send-verification-email',
  },
  {
    id: 'verify-email',
  },
  {
    id: 'reset-password',
  }
);

export function ForgotPassword() {
  const navigate = useNavigate({
    from: '/forgot-password',
  });
  const { email, step, otp } = useSearch({
    from: '/forgot-password',
  });
  const { t } = useLingui();

  const stepper = useStepper();

  useEffect(() => {
    if (email && step === 'verify-email') {
      stepper.goTo('verify-email');
    }
    if (email && otp && step === 'reset-password') {
      stepper.goTo('reset-password');
    }
  }, [step, email, stepper.goTo, otp]);

  return (
    <div className='flex w-full max-w-sm flex-col'>
      <Card className='gap-4'>
        <CardHeader className='flex'>
          <Button
            size='sm'
            variant='ghost'
            onClick={() => {
              navigate({ to: '/login' });
            }}>
            <LucideMoveLeft /> {t`Back to Login`}
          </Button>
        </CardHeader>
        <CardHeader className='text-center'>
          <CardTitle className='text-xl'>{t`Forgot Password`}</CardTitle>
        </CardHeader>
        <CardContent>
          {stepper.switch({
            'send-verification-email': () => (
              <SendVerificationEmail
                email={email}
                nextStep={async (email) => {
                  stepper.goTo('verify-email');
                  await navigate({
                    to: '.',
                    search: {
                      email,
                      step: 'verify-email',
                    },
                  });
                }}
              />
            ),
            'verify-email': () => (
              <VerifyEmail
                nextStep={async (email, otp) => {
                  stepper.goTo('reset-password');
                  await navigate({
                    to: '.',
                    search: {
                      email,
                      otp: otp,
                      step: 'reset-password',
                    },
                  });
                }}
              />
            ),
            'reset-password': () => (
              <ResetPassword
                onSuccess={async () => {
                  toast.success(t`Password changed successfully!`);
                  await navigate({
                    to: '/login',
                  });
                }}
              />
            ),
          })}
        </CardContent>
      </Card>
    </div>
  );
}
