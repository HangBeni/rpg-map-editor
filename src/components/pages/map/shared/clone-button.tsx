import { t } from '@lingui/core/macro';
import { useMutation } from '@tanstack/react-query';
import { useNavigate, useRouteContext } from '@tanstack/react-router';
import { CopyPlus } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';

export function CloneButton({ mapId }: { mapId: string }) {
  const { trpc, queryClient } = useRouteContext({ from: '/_protected' });
  const navigate = useNavigate();
  const { mutateAsync, isPending } = useMutation(
    trpc.map.clone.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.map.list.pathKey(),
        });
      },
    })
  );

  const handleClone = async () => {
    try {
      const newId = await mutateAsync({ mapId });
      await navigate({ to: '/map/$id', params: { id: newId } });
    } catch (error) {
      toast.error(t`Could not clone map`, {
        description: Error.isError(error) ? error.message : undefined,
      });
    }
  };

  return (
    <Button
      type='button'
      aria-label={t`Clone map`}
      size='default'
      variant='ghost'
      className='bg-transparent'
      disabled={isPending}
      onClick={() => void handleClone()}>
      <CopyPlus className='size-4' />
      <span className='hidden sm:inline'>{t`Clone`}</span>
    </Button>
  );
}
