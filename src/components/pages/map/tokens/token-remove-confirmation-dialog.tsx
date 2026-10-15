import { useLingui } from '@lingui/react/macro';

import BlockerDialog from '@/components/blocker-dialog';
import type { PlacedToken } from '@/db/schemas/token-instance/validation';
import { getPlacedTokenName } from '@/utils/token-instance';

export function TokenRemoveConfirmationDialog({
  deletingToken,
  setDeleteTokenId,
  removeToken,
}: {
  deletingToken: PlacedToken | undefined;
  setDeleteTokenId: (id: string | null) => void;
  removeToken: (id: string) => void;
}) {
  const { t } = useLingui();
  return (
    <BlockerDialog
      open={!!deletingToken}
      title={t`Remove token?`}
      description={
        deletingToken
          ? t`Remove ${getPlacedTokenName(deletingToken)} from this play map? This cannot be undone.`
          : null
      }
      confirmLabel={t`Remove token`}
      destructive
      onCancel={() => setDeleteTokenId(null)}
      onProceed={() => {
        if (deletingToken) removeToken(deletingToken.id);
        setDeleteTokenId(null);
      }}
    />
  );
}
