import { useLingui } from '@lingui/react/macro';
import { Loader2Icon } from 'lucide-react';

export function Loader() {
  const { t } = useLingui();
  return (
    <div
      role='status'
      className='flex min-h-32 items-center justify-center gap-2 text-sm font-medium text-muted-foreground'>
      <Loader2Icon
        aria-hidden
        className='size-5 text-primary motion-safe:animate-spin'
      />
      {t`Loading…`}
    </div>
  );
}
