import { useLingui } from '@lingui/react/macro';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { getPlacedTokenName } from '@/utils/token-instance';

export function TokenRemoveConfirmationDialog({
  deletingToken,
  setDeleteTokenId,
  removeToken,
}: {
  deletingToken: any;
  setDeleteTokenId: (id: string | null) => void;
  removeToken: (id: string) => void;
}) {
  const { t } = useLingui();
  return (
    <Dialog
      open={!!deletingToken}
      onOpenChange={(open) => {
        if (!open) setDeleteTokenId(null);
      }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Remove token?`}</DialogTitle>
          <DialogDescription>
            {deletingToken
              ? t`Remove ${getPlacedTokenName(deletingToken)} from this play map? This cannot be undone.`
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => setDeleteTokenId(null)}>{t`Cancel`}</Button>
          <Button
            variant='destructive'
            onClick={() => {
              if (deletingToken) removeToken(deletingToken.id);
              setDeleteTokenId(null);
            }}>{t`Remove token`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
