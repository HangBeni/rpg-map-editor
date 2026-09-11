import { useLingui } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';

import { authClient } from '@/auth-client';
import { Button } from '@/components/ui/button';

export default function SignOutButton() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <Button
      type='button'
      variant='outline'
      onClick={async () => {
        await authClient.signOut(undefined, {
          onSuccess: async () => {
            await queryClient.setQueryData(['user'], null);
            await navigate({
              to: '/',
            });
          },
        });
      }}>
      {t`Sign out`}
    </Button>
  );
}
