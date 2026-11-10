import { useLingui } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { ArrowUpLeft } from 'lucide-react';

import { authClient } from '@/auth-client';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/utils';

export default function SignOutButton() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();
  return (
    <Button
      type='button'
      aria-label={t`Sign out`}
      variant='outline'
      size={isMobile ? 'icon' : 'default'}
      onClick={async () => {
        await authClient.signOut(undefined, {
          onSuccess: async () => {
            await router.options.context.dbClient.cleanup();
            await queryClient.setQueryData(['user'], null);
            await navigate({
              to: '/',
            });
          },
        });
      }}>
      <ArrowUpLeft className='size-5' />
      <span className={cn(isMobile && 'hidden')}>{t`Sign out`}</span>
    </Button>
  );
}
