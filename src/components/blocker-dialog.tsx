import { useLingui } from '@lingui/react/macro';
import type { ReactNode } from 'react';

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
  onProceed?: () => void | Promise<void>;
  title?: ReactNode;
  description?: ReactNode;
  confirmLabel?: ReactNode;
  destructive?: boolean;
  pending?: boolean;
  className?: string;
}

export default function BlockerDialog({
  open,
  onCancel,
  onProceed,
  title,
  description,
  confirmLabel,
  destructive = false,
  pending = false,
  className,
}: BlockerDialogProps) {
  const { t } = useLingui();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !pending) onCancel();
      }}>
      <DialogContent showCloseButton={!pending} className={className}>
        <DialogHeader>
          <DialogTitle>
            {title ?? t`Are you sure you want to proceed?`}
          </DialogTitle>
          <DialogDescription>
            {description ?? t`All your changes will be lost if you proceed.`}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type='button'
            disabled={pending}
            variant='outline'
            onClick={onCancel}>
            {onProceed ? t`Cancel` : t`Close`}
          </Button>
          {onProceed && (
            <Button
              type='button'
              loading={pending}
              variant={destructive ? 'destructive' : 'default'}
              onClick={onProceed}>
              {confirmLabel ?? t`Proceed`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
