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

interface BlockerDialogProps {
  open: boolean;
  onCancel: () => void;
  onProceed: () => void;
}

export default function BlockerDialog({
  open,
  onCancel,
  onProceed,
}: BlockerDialogProps) {
  const { t } = useLingui();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onCancel();
      }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t`Are you sure you want to proceed?`}</DialogTitle>
          <DialogDescription>
            {t`All your changes will be lost if you proceed.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            onClick={onCancel}>{t`Cancel`}</Button>
          <Button type='button' onClick={onProceed}>
            {t`Proceed`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
