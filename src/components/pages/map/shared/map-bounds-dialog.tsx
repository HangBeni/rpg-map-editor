import { useLingui } from '@lingui/react/macro';

import BlockerDialog from '@/components/blocker-dialog';

export function MapBoundsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLingui();
  return (
    <BlockerDialog
      open={open}
      onCancel={onClose}
      title={t`Outside the map bounds`}
      description={t`This action is outside the map bounds. Session map borders are fixed. Keep the entire token or item inside the map.`}
    />
  );
}
