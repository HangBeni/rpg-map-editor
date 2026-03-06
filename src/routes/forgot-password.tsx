import { createFileRoute, stripSearchParams } from '@tanstack/react-router';
import z from 'zod';

import { ForgotPassword } from '@/components/forgot-password';
import { LanguageSwitcher } from '@/components/language-switcher';
import { ThemeSwitcher } from '@/components/theme-switcher';

export const Route = createFileRoute('/forgot-password')({
  component: RouteComponent,
  validateSearch: z.object({
    email: z.string().optional(),
    step: z
      .enum(['send-verification-email', 'verify-email', 'reset-password'])
      .optional(),
    otp: z.string().optional(),
  }),
  search: {
    middlewares: [
      stripSearchParams({
        email: '',
        step: 'send-verification-email',
        otp: '',
      }),
    ],
  },
});

function RouteComponent() {
  return (
    <div className='flex min-h-screen items-center justify-center bg-linear-to-br from-background via-background to-muted/20 p-4'>
      <div className='absolute top-4 right-4 flex items-center gap-2'>
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
      <ForgotPassword />
    </div>
  );
}
