import { useLingui } from '@lingui/react/macro';
import { Crown, Globe2, Users } from 'lucide-react';

export function ItemAccess({
  owned,
  isPublic,
}: {
  owned: boolean;
  isPublic: boolean;
}) {
  const { t } = useLingui();
  const Icon = owned ? Crown : isPublic ? Globe2 : Users;
  return (
    <span className='inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground'>
      <Icon aria-hidden className={owned ? 'size-4 text-primary' : 'size-4'} />
      {owned ? t`Owned` : isPublic ? t`Public` : t`Shared`}
    </span>
  );
}
