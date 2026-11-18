import type { ApiKey } from '@better-auth/api-key';
import { useLingui } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { authClient } from '@/auth-client';
import BlockerDialog from '@/components/blocker-dialog';
import { getAuthClientErrorMessage } from '@/utils/auth-client-utils';

interface DeleteApiKeyDialogProps {
  open: boolean;
  onClose: () => void;
  apiKey: Pick<ApiKey, 'id' | 'name'>;
}

export function DeleteApiKeyDialog({
  open,
  onClose,
  apiKey,
}: DeleteApiKeyDialogProps) {
  const { t } = useLingui();
  const queryClient = useQueryClient();

  const deleteKey = useMutation({
    mutationFn: async () => {
      const { error } = await authClient.apiKey.delete({ keyId: apiKey.id });
      if (error) throw new Error(error.code ?? error.message);
    },
    onSuccess: () => {
      toast.success(t`API key deleted`);
      queryClient.invalidateQueries({ queryKey: ['apiKey', 'list'] });
      onClose();
    },
    onError: (error) => {
      if (!Error.isError(error)) return;
      toast.error(t`Error during deleting the API key`, {
        description: getAuthClientErrorMessage(error.message),
      });
    },
  });

  return (
    <BlockerDialog
      open={open}
      onCancel={onClose}
      onProceed={() => deleteKey.mutate()}
      title={t`Delete API key`}
      description={t`This action cannot be undone. The key will stop working immediately.`}
      confirmLabel={t`Delete`}
      destructive
      pending={deleteKey.isPending}
    />
  );
}
