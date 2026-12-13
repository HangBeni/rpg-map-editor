import { useLingui } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { LogOut } from 'lucide-react';

import { authClient } from '@/auth-client';
import { Button } from '@/components/ui/button';
import { useTRPCClient } from '@/trpc/client';

export default function SignOutButton() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const router = useRouter();
  const queryClient = useQueryClient();
  const trpcClient = useTRPCClient();
  return (
    <Button
      type='button'
      aria-label={t`Sign out`}
      variant='link'
      className='text-muted-foreground hover:text-foreground max-lg:size-9 max-lg:p-0'
      onClick={async () => {
        const { data: session } = await authClient.getSession();
        if (session?.user.isAnonymous) {
          // Reassign the guest's tokens to the GM and delete their anonymous
          // data before signing out. Failures are non-fatal: the sign-out
          // below still runs so the guest can always leave.
          await trpcClient.user.signOutGuest.mutate().catch(() => undefined);
        }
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
      <LogOut aria-hidden className='size-4' />
      <span className='hidden lg:inline'>{t`Sign out`}</span>
    </Button>
  );
}
